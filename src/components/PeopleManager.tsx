import React, { useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import type { Person, Debt } from '../types';
import { 
  UserPlus, 
  Trash2, 
  Edit3, 
  Plus, 
  User, 
  Tag, 
  ChevronRight, 
  FolderLock,
  History,
  TrendingDown,
  TrendingUp,
  Receipt,
  ArrowUpRight,
  ArrowDownLeft,
  X
} from 'lucide-react';

export const PeopleManager: React.FC = () => {
  const people = useAppStore(state => state.people);
  const addPerson = useAppStore(state => state.addPerson);
  const updatePerson = useAppStore(state => state.updatePerson);
  const deletePerson = useAppStore(state => state.deletePerson);
  const transactions = useAppStore(state => state.transactions);
  const debts = useAppStore(state => state.debts);

  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);

  // Forms modals
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);

  const [nameInput, setNameInput] = useState<string>('');
  const [aliasesInput, setAliasesInput] = useState<string>(''); // comma-separated

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;

    const aliases = aliasesInput
      .split(',')
      .map(a => a.trim())
      .filter(a => a !== '');

    const newId = addPerson(nameInput.trim(), aliases);
    setSelectedPersonId(newId);
    
    // Reset Form
    setNameInput('');
    setAliasesInput('');
    setShowAddForm(false);
  };

  const handleEditClick = (person: Person) => {
    setEditingPerson(person);
    setNameInput(person.name);
    setAliasesInput(person.aliases.join(', '));
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPerson || !nameInput.trim()) return;

    const aliases = aliasesInput
      .split(',')
      .map(a => a.trim())
      .filter(a => a !== '');

    updatePerson(editingPerson.id, nameInput.trim(), aliases);
    
    // Reset Form
    setNameInput('');
    setAliasesInput('');
    setEditingPerson(null);
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Wiping a contact deletes their alias patterns, wipes all their registered debts, and unlinks associated transactions. Continue?")) {
      deletePerson(id);
      if (selectedPersonId === id) {
        setSelectedPersonId(null);
      }
    }
  };

  // Selected contact computations
  const activePerson = people.find(p => p.id === selectedPersonId);
  const activePersonDebts = debts.filter(d => d.personId === selectedPersonId);
  const activePersonTransactions = transactions.filter(tx => tx.linkedPersonId === selectedPersonId && tx.isConfirmed);

  const totalOwesMe = activePersonDebts
    .filter(d => d.direction === 'OWE_ME')
    .reduce((sum, d) => sum + d.outstandingAmount, 0);

  const totalIOwe = activePersonDebts
    .filter(d => d.direction === 'I_OWE')
    .reduce((sum, d) => sum + d.outstandingAmount, 0);

  const netBalance = totalOwesMe - totalIOwe;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      
      {/* Contact List Column */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base font-display">Contacts ({people.length})</h3>
            <p className="text-xs text-slate-500">Manage contact alias registries.</p>
          </div>
          <button
            onClick={() => {
              setShowAddForm(true);
              setEditingPerson(null);
              setNameInput('');
              setAliasesInput('');
            }}
            className="p-2 bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 rounded-xl hover:bg-indigo-500/20 active:scale-95 transition-all flex items-center gap-1 text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>

        {people.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400 italic border border-dashed border-slate-250 dark:border-slate-800 rounded-xl">
            No contacts created. Add contacts with UPI/Phone aliases to initiate auto-matching logic.
          </div>
        ) : (
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {people.map((person) => {
              const isActive = person.id === selectedPersonId;
              const personDebtsList = debts.filter(d => d.personId === person.id);
              const oMe = personDebtsList.filter(d => d.direction === 'OWE_ME').reduce((sum, d) => sum + d.outstandingAmount, 0);
              const iO = personDebtsList.filter(d => d.direction === 'I_OWE').reduce((sum, d) => sum + d.outstandingAmount, 0);
              const bal = oMe - iO;

              return (
                <div
                  key={person.id}
                  onClick={() => setSelectedPersonId(person.id)}
                  className={`
                    flex items-center justify-between p-3 rounded-xl border cursor-pointer active:scale-[0.99] transition-all text-xs group
                    ${isActive 
                      ? 'bg-indigo-500/10 border-indigo-500/35 shadow-indigo-950/5' 
                      : 'bg-slate-50 dark:bg-slate-850/60 border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700'}
                  `}
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className={`p-2 rounded-lg border ${isActive ? 'bg-indigo-500/20 border-indigo-500/20 text-indigo-500' : 'bg-slate-100 dark:bg-slate-800 border-slate-200/50 dark:border-slate-850 text-slate-500'}`}>
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block truncate">{person.name}</span>
                      <span className="text-[10px] text-slate-400 font-medium truncate block">
                        {person.aliases.length > 0 ? person.aliases.join(', ') : 'No aliases defined'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {bal !== 0 && (
                      <span className={`font-bold font-display px-2 py-0.5 rounded text-[10px] ${bal > 0 ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                        {bal > 0 ? 'Rec: ' : 'Pay: '}₹{Math.abs(bal).toLocaleString('en-IN')}
                      </span>
                    )}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEditClick(person);
                      }}
                      className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-slate-650 dark:hover:text-slate-200"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(person.id);
                      }}
                      className="p-1 hover:bg-rose-500/15 rounded text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Contact Details Column */}
      <div className="lg:col-span-2 space-y-6">
        
        {/* Forms Overlay */}
        {(showAddForm || editingPerson) && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h3 className="font-bold text-base font-display mb-4">
              {editingPerson ? `Modify Contact: ${editingPerson.name}` : 'Register New Contact'}
            </h3>
            
            <form onSubmit={editingPerson ? handleEditSubmit : handleAddSubmit} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rahul Kumar"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">UPI IDs, Names or Phone Aliases</label>
                <input
                  type="text"
                  placeholder="e.g. rahul@ybl, 9876543210, Rahul K (separate with commas)"
                  value={aliasesInput}
                  onChange={(e) => setAliasesInput(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors"
                />
                <span className="text-[10px] text-slate-400 block leading-relaxed mt-1">
                  Aliases are scanned case-insensitively. Define handles so ReconPay can automatically recommend transaction matches.
                </span>
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    setEditingPerson(null);
                  }}
                  className="flex-1 px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-500 font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white font-semibold rounded-xl shadow active:scale-95"
                >
                  {editingPerson ? 'Save Changes' : 'Register Contact'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Detailed contact ledger viewport */}
        {!activePerson ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 shadow-sm text-center flex flex-col items-center justify-center space-y-4">
            <FolderLock className="w-12 h-12 text-slate-500" />
            <div className="space-y-1">
              <h4 className="font-bold text-lg">Contact Ledger Details</h4>
              <p className="text-xs text-slate-400 max-w-xs">
                Select a contact from the left list to explore their outstanding balances, historical repayments, and auto-match details.
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6 animate-in fade-in duration-200">
            
            {/* Roster Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-850 pb-5">
              <div className="flex items-center space-x-4">
                <div className="p-3 bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 rounded-xl">
                  <User className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-bold text-xl text-slate-800 dark:text-slate-150 font-display">{activePerson.name}</h3>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {activePerson.aliases.map((alias, i) => (
                      <span key={i} className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-800 text-[10px] font-mono text-slate-500 dark:text-slate-400 rounded-md">
                        <Tag className="w-2.5 h-2.5" /> {alias}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Aggregated stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              
              <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-xl">
                <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider block">Owes Me</span>
                <span className="text-lg font-bold font-display text-emerald-500 block mt-1">
                  ₹{totalOwesMe.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="p-4 bg-rose-500/5 border border-rose-500/10 rounded-xl">
                <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider block">I Owe</span>
                <span className="text-lg font-bold font-display text-rose-500 block mt-1">
                  ₹{totalIOwe.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="p-4 bg-indigo-500/5 border border-indigo-500/10 rounded-xl">
                <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider block">Net exposure</span>
                <span className={`text-lg font-bold font-display block mt-1 ${netPosition >= 0 ? 'text-indigo-500' : 'text-rose-500'}`}>
                  {netPosition < 0 ? '-' : ''}₹{Math.abs(netPosition).toLocaleString('en-IN')}
                </span>
              </div>

            </div>

            {/* Active Ledger Debts */}
            <div className="space-y-3">
              <h4 className="font-bold text-sm font-display flex items-center gap-1.5">
                <History className="w-4 h-4 text-indigo-500" /> Pending Debts Ledger
              </h4>
              {activePersonDebts.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-850/30 rounded-xl border border-slate-100 dark:border-slate-850">
                  No active debts logged for this contact.
                </div>
              ) : (
                <div className="space-y-2">
                  {activePersonDebts.map((debt) => (
                    <div 
                      key={debt.id}
                      className="p-3 bg-slate-50 dark:bg-slate-850/50 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-xs gap-3"
                    >
                      <div className="space-y-1">
                        <span className="font-bold text-slate-800 dark:text-slate-200 block">{debt.description}</span>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                          <span>Logged: {debt.creationDate}</span>
                          <span>•</span>
                          <span className={`font-semibold ${debt.direction === 'OWE_ME' ? 'text-emerald-500' : 'text-rose-500'}`}>
                            {debt.direction === 'OWE_ME' ? 'They owe me' : 'I owe them'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right space-y-1">
                        <span className="font-bold font-display block text-slate-800 dark:text-slate-100">
                          ₹{debt.outstandingAmount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 block">Original: ₹{debt.originalAmount}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Confirmed Transactions log */}
            <div className="space-y-3">
              <h4 className="font-bold text-sm font-display flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-indigo-500" /> Historical Reconciled Transactions ({activePersonTransactions.length})
              </h4>
              {activePersonTransactions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-850/30 rounded-xl border border-slate-100 dark:border-slate-850">
                  No statement transactions reconciled to this contact.
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                        <tr>
                          <th className="p-2.5 font-bold text-slate-500">Date</th>
                          <th className="p-2.5 font-bold text-slate-500">Narration</th>
                          <th className="p-2.5 font-bold text-slate-500 text-right">Amount</th>
                          <th className="p-2.5 font-bold text-slate-500 text-center">Type</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {activePersonTransactions.map((tx) => (
                          <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20">
                            <td className="p-2.5 text-slate-500">{tx.date}</td>
                            <td className="p-2.5 font-medium truncate max-w-xs text-slate-700 dark:text-slate-300" title={tx.description}>
                              {tx.description}
                            </td>
                            <td className="p-2.5 text-right font-bold text-slate-800 dark:text-slate-200">
                              ₹{tx.amount.toLocaleString('en-IN')}
                            </td>
                            <td className="p-2.5 text-center">
                              <span className={`inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold ${tx.type === 'CREDIT' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                                {tx.type === 'CREDIT' ? 'Received' : 'Paid'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

      </div>

    </div>
  );
};
