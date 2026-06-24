import React, { useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import type { Debt } from '../types';
import { 
  Plus, 
  Trash2, 
  CircleDollarSign, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Link2,
  Calendar,
  X,
  FileSpreadsheet
} from 'lucide-react';

export const DebtTracker: React.FC = () => {
  const people = useAppStore(state => state.people);
  const debts = useAppStore(state => state.debts);
  const transactions = useAppStore(state => state.transactions);
  
  const addDebt = useAppStore(state => state.addDebt);
  const deleteDebt = useAppStore(state => state.deleteDebt);

  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [selectedPersonId, setSelectedPersonId] = useState<string>('');
  const [direction, setDirection] = useState<'OWE_ME' | 'I_OWE'>('OWE_ME');
  const [description, setDescription] = useState<string>('');
  const [originalAmount, setOriginalAmount] = useState<string>('');
  const [creationDate, setCreationDate] = useState<string>(new Date().toISOString().substring(0, 10));

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPersonId || !description.trim() || !originalAmount) return;

    addDebt(
      selectedPersonId,
      direction,
      description.trim(),
      parseFloat(originalAmount),
      creationDate
    );

    // Reset Form
    setSelectedPersonId('');
    setDescription('');
    setOriginalAmount('');
    setCreationDate(new Date().toISOString().substring(0, 10));
    setShowAddForm(false);
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Are you sure you want to delete this debt ledger entry? Linked transactions will be unlinked.")) {
      deleteDebt(id);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header and Add Button */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight font-display">Debts Ledger</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Track and manage manual debts and associate bank repayments.</p>
        </div>
        
        {people.length > 0 && (
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all shadow-md shadow-indigo-950/10 cursor-pointer"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddForm ? 'Close Editor' : 'Register Debt'}</span>
          </button>
        )}
      </div>

      {/* Warning if no contacts */}
      {people.length === 0 && (
        <div className="flex items-center space-x-3 p-4 bg-amber-500/10 border border-amber-500/20 text-amber-500 rounded-xl text-xs">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <div>
            <span className="font-bold block">No Contacts Created Yet</span>
            <span className="font-medium text-slate-400 block mt-0.5">Please create at least one contact in the People manager before registering manual debts.</span>
          </div>
        </div>
      )}

      {/* Register Debt Form Container */}
      {showAddForm && people.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm max-w-xl animate-in fade-in duration-200">
          <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 mb-4">Register Debt Ledger Entry</h3>
          
          <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Contact Person</label>
                <select
                  required
                  value={selectedPersonId}
                  onChange={(e) => setSelectedPersonId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors"
                >
                  <option value="">-- Choose Contact --</option>
                  {people.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Debt Direction</label>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as any)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors"
                >
                  <option value="OWE_ME">They Owe Me (Receivable)</option>
                  <option value="I_OWE">I Owe Them (Payable)</option>
                </select>
              </div>

            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Original Amount (INR)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  placeholder="e.g. 5000"
                  value={originalAmount}
                  onChange={(e) => setOriginalAmount(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Creation Date</label>
                <input
                  type="date"
                  required
                  value={creationDate}
                  onChange={(e) => setCreationDate(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Description / Narration</label>
              <input
                type="text"
                required
                placeholder="e.g. Lent for trip bookings, Dinner shares..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors"
              />
            </div>

            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="flex-1 px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-500 font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white font-semibold rounded-xl shadow active:scale-95"
              >
                Log Debt Entry
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Debts Grid */}
      {debts.length === 0 ? (
        <div className="py-20 text-center border-2 border-dashed border-slate-200 dark:border-slate-850 rounded-2xl space-y-4">
          <CircleDollarSign className="w-12 h-12 text-slate-500 mx-auto animate-pulse" />
          <div className="space-y-1">
            <h4 className="font-bold text-lg">No Debt Ledger Entries</h4>
            <p className="text-slate-400 text-xs max-w-sm mx-auto">
              You haven't logged any debts yet. Register debts to match repayments from your uploaded bank statements.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {debts.map((debt) => {
            const contact = people.find(p => p.id === debt.personId);
            const isOweMe = debt.direction === 'OWE_ME';
            const progress = debt.originalAmount > 0 
              ? (debt.settledAmount / debt.originalAmount) * 100 
              : 0;

            // Find linked transactions
            const linkedTxs = transactions.filter(t => t.linkedDebtId === debt.id && t.isConfirmed);

            return (
              <div 
                key={debt.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4 hover:border-slate-350 dark:hover:border-slate-700/80 transition-colors"
              >
                {/* Header Info */}
                <div className="flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <span className="font-bold text-slate-800 dark:text-slate-100 block truncate text-sm">{debt.description}</span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="font-semibold text-indigo-400">{contact?.name || 'Unknown'}</span>
                      <span>•</span>
                      <span className="flex items-center gap-0.5"><Calendar className="w-3.5 h-3.5" /> {debt.creationDate}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDelete(debt.id)}
                    className="p-1.5 hover:bg-rose-500/10 rounded-lg text-slate-400 hover:text-rose-500 shrink-0"
                    title="Wipe Debt Log"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                    <span className={isOweMe ? 'text-emerald-500' : 'text-rose-500'}>
                      {isOweMe ? 'Receivable' : 'Payable'}
                    </span>
                    <span className="text-slate-400">
                      {Math.floor(progress)}% Settled
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      style={{ width: `${Math.min(100, progress)}%` }}
                      className={`h-full rounded-full ${isOweMe ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    />
                  </div>
                </div>

                {/* Ledgers Summary */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1 border-t border-slate-100 dark:border-slate-850">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-450 block">Original</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">₹{debt.originalAmount}</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-455 block">Settled</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">₹{debt.settledAmount}</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-460 block">Outstanding</span>
                    <span className={`font-extrabold ${debt.outstandingAmount > 0 ? (isOweMe ? 'text-emerald-500' : 'text-rose-500') : 'text-slate-400'}`}>
                      ₹{debt.outstandingAmount}
                    </span>
                  </div>
                </div>

                {/* Linked Repayments block */}
                {linkedTxs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Link2 className="w-3.5 h-3.5" /> Reconciled Transactions ({linkedTxs.length})
                    </span>
                    <div className="max-h-24 overflow-y-auto space-y-1 text-[10px] pr-1">
                      {linkedTxs.map(t => (
                        <div key={t.id} className="flex justify-between p-1.5 bg-slate-50 dark:bg-slate-850 rounded border border-slate-150/50 dark:border-slate-800/80">
                          <span className="truncate max-w-[140px] text-slate-500" title={t.description}>{t.description}</span>
                          <span className={`font-bold ${t.type === 'CREDIT' ? 'text-emerald-500' : 'text-rose-500'}`}>
                            {t.type === 'CREDIT' ? '+' : '-'}₹{t.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};
