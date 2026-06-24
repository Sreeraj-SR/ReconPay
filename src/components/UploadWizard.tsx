import React, { useState, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import { extractPDFLines, getParser, extractCSVLines } from '../parsers';
import { detectMerchant, reconcileTransaction, extractNameFromDescription } from '../engine/reconciliation';
import type { Transaction } from '../types';
import { 
  Upload, 
  ChevronRight, 
  AlertCircle, 
  Lock, 
  Loader2, 
  CheckCircle2, 
  HelpCircle,
  Undo2,
  FileText,
  FileCheck,
  Building2
} from 'lucide-react';

const BANKS = [
  { id: 'SBI', name: 'State Bank of India', color: 'bg-blue-600/10 border-blue-500/30 text-blue-500' },
  { id: 'HDFC', name: 'HDFC Bank', color: 'bg-indigo-600/10 border-indigo-500/30 text-indigo-500' },
  { id: 'ICICI', name: 'ICICI Bank', color: 'bg-orange-600/10 border-orange-500/30 text-orange-500' },
  { id: 'FEDERAL', name: 'Federal Bank', color: 'bg-teal-600/10 border-teal-500/30 text-teal-500' },
  { id: 'CANARA', name: 'Canara Bank', color: 'bg-yellow-600/10 border-yellow-500/30 text-yellow-650' },
  { id: 'AXIS', name: 'Axis Bank', color: 'bg-burgundy bg-rose-600/10 border-rose-500/30 text-rose-500' },
];

export const UploadWizard: React.FC = () => {
  const addTransactions = useAppStore(state => state.addTransactions);
  const people = useAppStore(state => state.people);

  const [step, setStep] = useState<number>(1);
  const [selectedBank, setSelectedBank] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState<string>('');
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [rawLinesPreview, setRawLinesPreview] = useState<string[][]>([]);
  
  const [previewTxs, setPreviewTxs] = useState<Transaction[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Record<number, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleBankSelect = (bankId: string) => {
    setSelectedBank(bankId);
    setStep(2);
    setError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      const extension = selected.name.split('.').pop()?.toLowerCase();
      if (extension !== 'pdf' && extension !== 'csv') {
        setError('Only PDF and CSV files are supported.');
        return;
      }
      setFile(selected);
      setError(null);
      triggerParse(selected, selectedBank!, '');
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const selected = e.dataTransfer.files[0];
      const extension = selected.name.split('.').pop()?.toLowerCase();
      if (extension !== 'pdf' && extension !== 'csv') {
        setError('Only PDF and CSV files are supported.');
        return;
      }
      setFile(selected);
      setError(null);
      triggerParse(selected, selectedBank!, '');
    }
  };

  const triggerParse = async (pdfFile: File, bank: string, pdfPassword?: string) => {
    setIsParsing(true);
    setError(null);
    setRawLinesPreview([]);
    setStep(4);

    try {
      const fileType = pdfFile.name.split('.').pop()?.toLowerCase();
      
      // Step 1: Extract rows using appropriate extractor
      let rawLines: string[][];
      if (fileType === 'csv') {
        rawLines = await extractCSVLines(pdfFile);
      } else {
        rawLines = await extractPDFLines(pdfFile, pdfPassword, bank);
      }
      setRawLinesPreview(rawLines);
      
      // Step 2: Select appropriate parser
      const parser = getParser(bank);
      
      // Step 3: Run bank statement text parser
      const parsedData = parser.parse(rawLines);

      if (parsedData.length === 0) {
        throw new Error('No transactions found. Ensure you selected the correct bank and uploaded a valid statement.');
      }

      // Step 4: Extract new people names from transaction descriptions and add them in a single batch
      const currentPeopleList = [...useAppStore.getState().people];
      const peopleToCreate: { name: string; aliases: string[] }[] = [];
      
      parsedData.forEach(item => {
        const merchantDetails = detectMerchant(item.description);
        if (merchantDetails.isMerchant) return;
        
        const existingMatch = reconcileTransaction(item.description, currentPeopleList);
        if (existingMatch.linkedPersonId) return; // already matches a person
        
        const extracted = extractNameFromDescription(item.description);
        if (extracted) {
          const alreadyCreated = currentPeopleList.find(p => p.name.toLowerCase() === extracted.name.toLowerCase());
          const alreadyStaged = peopleToCreate.find(p => p.name.toLowerCase() === extracted.name.toLowerCase());
          
          if (!alreadyCreated && !alreadyStaged) {
            const aliases = extracted.alias ? [extracted.alias] : [];
            peopleToCreate.push({ name: extracted.name, aliases });
          }
        }
      });
      
      if (peopleToCreate.length > 0) {
        useAppStore.getState().addPeopleBatch(peopleToCreate);
      }
      
      const finalPeople = useAppStore.getState().people;

      // Step 5: Map raw parsed data into Normalized Transaction Models
      const normalized: Transaction[] = parsedData.map((item, index) => {
        const id = `tx_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 5)}`;
        
        // Check for merchant matching
        const merchantDetails = detectMerchant(item.description);
        
        // Attempt contacts reconciliation match
        const match = reconcileTransaction(item.description, finalPeople);

        return {
          id,
          date: item.date,
          description: item.description,
          amount: item.amount,
          type: item.type,
          category: merchantDetails.isMerchant ? merchantDetails.category : item.category,
          referenceNumber: item.referenceNumber,
          merchantFlag: merchantDetails.isMerchant,
          sourceBank: item.sourceBank,
          linkedPersonId: match.linkedPersonId,
          confidence: match.confidence || 0,
          matchReason: match.matchReason || '',
          isConfirmed: match.confidence >= 90 ? true : false // Auto-confirm high confidence matches
        };
      });

      setPreviewTxs(normalized);
      
      // Select all by default
      const selection: Record<number, boolean> = {};
      normalized.forEach((_, idx) => {
        selection[idx] = true;
      });
      setSelectedIndices(selection);
      
      setStep(5);
    } catch (err: any) {
      if (err.message === 'PASSWORD_REQUIRED') {
        setStep(3); // Prompt for password
      } else if (err.message === 'PASSWORD_INCORRECT') {
        setError('Incorrect password. Please try again.');
        setStep(3);
      } else {
        setError(err.message || 'An error occurred while parsing the bank statement.');
        setStep(2); // Go back to upload step
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    triggerParse(file!, selectedBank!, password);
  };

  const handleImport = () => {
    const toImport = previewTxs.filter((_, idx) => selectedIndices[idx]);
    if (toImport.length === 0) {
      alert('Please select at least one transaction to import.');
      return;
    }
    
    addTransactions(toImport);
    setStep(6);
  };

  const toggleSelectAll = () => {
    const allSelected = Object.values(selectedIndices).every(Boolean);
    const nextSelection: Record<number, boolean> = {};
    previewTxs.forEach((_, idx) => {
      nextSelection[idx] = !allSelected;
    });
    setSelectedIndices(nextSelection);
  };

  const toggleSelectIndex = (idx: number) => {
    setSelectedIndices(prev => ({
      ...prev,
      [idx]: !prev[idx]
    }));
  };

  return (
    <div className="w-full max-w-4xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-300">
      
      {/* Header Banner */}
      <div className="bg-slate-900 px-6 py-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <FileText className="w-6 h-6 text-indigo-400" />
          <div>
            <h2 className="text-lg font-bold text-white font-display">Statement Import Wizard</h2>
            <p className="text-xs text-slate-400">Step {step} of 6 • 100% In-Browser Secure Extraction</p>
          </div>
        </div>
        
        {/* Step dots */}
        <div className="flex items-center space-x-1.5">
          {[1, 2, 3, 4, 5, 6].map(s => (
            <div 
              key={s} 
              className={`w-2 h-2 rounded-full transition-all duration-300 ${s === step ? 'bg-indigo-400 w-4' : s < step ? 'bg-indigo-600' : 'bg-slate-700'}`}
            />
          ))}
        </div>
      </div>

      <div className="p-6">
        
        {/* STEP 1: Select Bank */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="text-center space-y-1.5">
              <h3 className="text-xl font-semibold tracking-tight font-display">Select Your Bank</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm">Choose the source bank of the statement you wish to import.</p>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {BANKS.map((bank) => (
                <button
                  key={bank.id}
                  onClick={() => handleBankSelect(bank.id)}
                  className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 hover:bg-indigo-500/5 rounded-xl cursor-pointer transition-all duration-200 group text-left active:scale-[0.98] glow-card"
                >
                  <div className="flex items-center space-x-3">
                    <div className={`p-2.5 rounded-lg border ${bank.color}`}>
                      <Building2 className="w-5 h-5" />
                    </div>
                    <span className="font-semibold text-sm tracking-tight">{bank.name}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 2: File Upload */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button 
                onClick={() => setStep(1)}
                className="flex items-center space-x-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 font-medium transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Change Bank</span>
              </button>
              <span className="text-xs uppercase font-bold text-indigo-500 px-2 py-0.5 rounded bg-indigo-500/10">
                {selectedBank} statement
              </span>
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-xl font-semibold tracking-tight font-display">Upload Bank Statement</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm">Drag and drop your statement PDF or CSV below or click to browse. We do not support password savings.</p>
            </div>

            <div 
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 bg-slate-50 dark:bg-slate-800/20 hover:bg-indigo-500/5 rounded-2xl p-10 flex flex-col items-center justify-center space-y-4 cursor-pointer transition-all duration-200"
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange}
                accept="application/pdf,.csv"
                className="hidden" 
              />
              <div className="p-4 bg-indigo-500/10 text-indigo-500 rounded-full">
                <Upload className="w-8 h-8" />
              </div>
              <div className="space-y-1 text-center">
                <p className="font-semibold text-sm">Drag and drop file here, or browse device</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">PDF or CSV Bank Statement (max 50MB)</p>
              </div>
            </div>

            {error && (
              <div className="space-y-4">
                <div className="flex items-center space-x-2 text-rose-500 bg-rose-500/10 border border-rose-500/20 px-4 py-3 rounded-xl text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
                
                {rawLinesPreview.length > 0 && (
                  <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Raw Extracted Text Preview (First 25 rows)</span>
                      <span className="text-[10px] text-slate-500 font-mono">Total Rows: {rawLinesPreview.length}</span>
                    </div>
                    <div className="max-h-60 overflow-y-auto font-mono text-[10px] space-y-1 bg-slate-950 text-slate-300 p-3 rounded-lg border border-slate-200/10">
                      {rawLinesPreview.slice(0, 25).map((line, idx) => (
                        <div key={idx} className="hover:bg-slate-900 py-0.5 px-1 rounded flex gap-2 text-left">
                          <span className="text-slate-500 select-none w-5 text-right">{idx + 1}</span>
                          <span className="text-slate-350">[{line.join(', ')}]</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 text-left">
                      If the preview contains text but shows 0 rows matched, the PDF file uses a different statement template than expected. If it shows strange symbols or is completely empty, it might be a scanned image-based PDF.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 3: Password Prompt */}
        {step === 3 && (
          <div className="space-y-6 max-w-md mx-auto">
            <div className="text-center space-y-2">
              <div className="p-3 bg-amber-500/10 text-amber-500 rounded-full border border-amber-500/20 w-fit mx-auto">
                <Lock className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-semibold tracking-tight font-display">Statement is Password Protected</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm">
                This PDF is encrypted by your bank. Enter the password below to decrypt and parse it locally.
              </p>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Statement Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter PDF password"
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 focus:border-indigo-500 rounded-xl text-sm focus:outline-none transition-all"
                  autoFocus
                />
              </div>

              {error && (
                <div className="flex items-center space-x-2 text-rose-500 bg-rose-500/10 border border-rose-500/20 px-3 py-2 rounded-lg text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex-1 px-4 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold rounded-xl text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-colors active:scale-[0.98]"
                >
                  Decrypt PDF
                </button>
              </div>
            </form>
          </div>
        )}

        {/* STEP 4: Parsing In Progress */}
        {step === 4 && (
          <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
            <Loader2 className="w-12 h-12 text-indigo-500 animate-spin" />
            <div className="space-y-1">
              <h4 className="font-semibold text-lg">Parsing Statement...</h4>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                Running row layout recognition and extraction algorithm locally on your CPU. No data leaves this browser.
              </p>
            </div>
          </div>
        )}

        {/* STEP 5: Transaction Preview Table */}
        {step === 5 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold tracking-tight font-display">Statement Preview ({previewTxs.length} Transactions)</h3>
                <p className="text-slate-500 dark:text-slate-400 text-xs">Review extracted data. Uncheck rows you do not wish to import.</p>
              </div>
              <div className="flex space-x-3 w-full sm:w-auto">
                <button 
                  onClick={() => setStep(2)}
                  className="flex-1 sm:flex-none px-4 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-sm font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleImport}
                  className="flex-1 sm:flex-none px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-sm font-semibold transition-all shadow-md shadow-indigo-950/20 active:scale-[0.98]"
                >
                  Import Selected ({Object.values(selectedIndices).filter(Boolean).length})
                </button>
              </div>
            </div>

            {/* Preview Grid */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3 w-10 text-center">
                      <input 
                        type="checkbox" 
                        checked={Object.values(selectedIndices).every(Boolean)}
                        onChange={toggleSelectAll}
                        className="rounded accent-indigo-600"
                      />
                    </th>
                    <th className="p-3 font-semibold text-slate-500 uppercase tracking-wider w-24">Date</th>
                    <th className="p-3 font-semibold text-slate-500 uppercase tracking-wider">Narration / Description</th>
                    <th className="p-3 font-semibold text-slate-500 uppercase tracking-wider text-right w-24">Amount</th>
                    <th className="p-3 font-semibold text-slate-500 uppercase tracking-wider w-20 text-center">Type</th>
                    <th className="p-3 font-semibold text-slate-500 uppercase tracking-wider w-28">Auto-Matched Contact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {previewTxs.map((tx, idx) => {
                    const isSelected = selectedIndices[idx] || false;
                    const matchedPerson = people.find(p => p.id === tx.linkedPersonId);

                    return (
                      <tr 
                        key={tx.id} 
                        className={`hover:bg-slate-50/50 dark:hover:bg-slate-850/40 transition-colors ${!isSelected ? 'opacity-55' : ''}`}
                      >
                        <td className="p-3 text-center">
                          <input 
                            type="checkbox" 
                            checked={isSelected}
                            onChange={() => toggleSelectIndex(idx)}
                            className="rounded accent-indigo-600"
                          />
                        </td>
                        <td className="p-3 text-slate-600 dark:text-slate-400 font-medium">{tx.date}</td>
                        <td className="p-3 max-w-xs truncate font-medium" title={tx.description}>
                          {tx.merchantFlag && (
                            <span className="inline-flex items-center text-[10px] font-bold text-amber-500 mr-1.5 uppercase px-1 rounded bg-amber-500/10 border border-amber-500/15">
                              Merchant
                            </span>
                          )}
                          {tx.description}
                        </td>
                        <td className="p-3 text-right font-bold">₹{tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        <td className="p-3 text-center">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${tx.type === 'CREDIT' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'}`}>
                            {tx.type === 'CREDIT' ? 'Received' : 'Paid'}
                          </span>
                        </td>
                        <td className="p-3">
                          {matchedPerson ? (
                            <div className="flex flex-col">
                              <span className="font-semibold text-slate-200">{matchedPerson.name}</span>
                              <span className="text-[10px] text-emerald-500 font-medium">Confidence: {tx.confidence}%</span>
                            </div>
                          ) : (
                            <span className="text-slate-500 italic">None</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STEP 6: Import Success */}
        {step === 6 && (
          <div className="py-8 flex flex-col items-center justify-center space-y-6 text-center">
            <div className="p-4 bg-emerald-500/10 text-emerald-500 rounded-full border border-emerald-500/20 animate-bounce">
              <FileCheck className="w-12 h-12" />
            </div>
            
            <div className="space-y-1">
              <h3 className="text-2xl font-bold tracking-tight text-white font-display">Statement Processed!</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm mx-auto">
                Transactions have been successfully normalized and added to your in-memory dashboard ledger.
              </p>
            </div>

            <button 
              onClick={() => {
                setSelectedBank(null);
                setFile(null);
                setPassword('');
                setPreviewTxs([]);
                setStep(1);
                // Return to dashboard
                useAppStore.getState().setCurrentView('dashboard');
              }}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-colors shadow-md shadow-indigo-950/20 active:scale-[0.98]"
            >
              Go to Dashboard
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
