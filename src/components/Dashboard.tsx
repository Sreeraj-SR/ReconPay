import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { 
  ArrowUpRight, 
  ArrowDownLeft, 
  Wallet, 
  TrendingUp, 
  CheckCircle, 
  Clock, 
  Percent, 
  Scale,
  Users,
  Check,
  X,
  FileSpreadsheet
} from 'lucide-react';

export const Dashboard: React.FC = () => {
  const transactions = useAppStore(state => state.transactions);
  const people = useAppStore(state => state.people);
  const debts = useAppStore(state => state.debts);
  const groups = useAppStore(state => state.groups);
  
  const confirmMatch = useAppStore(state => state.confirmTransactionMatch);
  const linkTransaction = useAppStore(state => state.linkTransactionToPerson);
  const unlinkTransaction = useAppStore(state => state.unlinkTransaction);
  const setCurrentView = useAppStore(state => state.setCurrentView);

  // 1. Calculations
  const receivables = debts
    .filter(d => d.direction === 'OWE_ME')
    .reduce((sum, d) => sum + d.outstandingAmount, 0);

  const payables = debts
    .filter(d => d.direction === 'I_OWE')
    .reduce((sum, d) => sum + d.outstandingAmount, 0);

  const netPosition = receivables - payables;

  // Debt Counts
  const pendingCount = debts.filter(d => d.status === 'PENDING').length;
  const partialCount = debts.filter(d => d.status === 'PARTIALLY_SETTLED').length;
  const settledCount = debts.filter(d => d.status === 'SETTLED').length;

  // Largest Debt
  const activeDebts = debts.filter(d => d.status !== 'SETTLED');
  const largestDebt = activeDebts.length > 0 
    ? activeDebts.reduce((max, d) => d.outstandingAmount > max.outstandingAmount ? d : max, activeDebts[0]) 
    : null;
  const largestDebtPerson = largestDebt ? people.find(p => p.id === largestDebt.personId) : null;

  // Recent Repayments (Confirmed transactions of opposite type linked to debts)
  const repayments = transactions
    .filter(tx => tx.isConfirmed && tx.linkedDebtId && (
      (tx.type === 'CREDIT' && debts.find(d => d.id === tx.linkedDebtId)?.direction === 'OWE_ME') ||
      (tx.type === 'DEBIT' && debts.find(d => d.id === tx.linkedDebtId)?.direction === 'I_OWE')
    ))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  // Unconfirmed Matches: Transactions auto-linked but not yet confirmed by the user
  const unconfirmedTxs = transactions
    .filter(tx => tx.linkedPersonId && !tx.isConfirmed && !tx.merchantFlag)
    .sort((a, b) => (b.confidence || 0) - (a.confidence || 0))
    .slice(0, 4);

  // Chart data: Debts per person
  const personDebts = people.map(person => {
    const personOutstanding = debts
      .filter(d => d.personId === person.id && d.status !== 'SETTLED')
      .reduce((sum, d) => {
        const factor = d.direction === 'OWE_ME' ? 1 : -1;
        return sum + (d.outstandingAmount * factor);
      }, 0);
    return { name: person.name, amount: personOutstanding };
  }).filter(p => p.amount !== 0);

  const maxChartVal = personDebts.length > 0 
    ? Math.max(...personDebts.map(p => Math.abs(p.amount))) 
    : 0;

  return (
    <div className="space-y-6">
      
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden shadow-lg">
        <div className="absolute top-0 right-0 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="z-10 space-y-1">
          <h2 className="text-xl md:text-2xl font-bold text-white font-display">Financial Position Overview</h2>
          <p className="text-slate-400 text-xs md:text-sm">
            {transactions.length > 0 
              ? `Reconciling ${transactions.length} normalized transactions from browser memory.`
              : 'Wipe-on-close zero-telemetry utility ledger active. Start by uploading a statement.'}
          </p>
        </div>
        {transactions.length === 0 ? (
          <button 
            onClick={() => setCurrentView('transactions')}
            className="z-10 px-5 py-2.5 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-sm font-semibold flex items-center gap-2 active:scale-[0.98] transition-all shadow-lg shadow-indigo-950/20 border border-indigo-500/30"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Upload Bank Statement</span>
          </button>
        ) : (
          <div className="flex space-x-3 z-10">
            <button 
              onClick={() => setCurrentView('transactions')}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/50 text-slate-200 rounded-xl text-xs font-semibold transition-all active:scale-[0.98]"
            >
              Upload More
            </button>
            <button 
              onClick={() => setCurrentView('debts')}
              className="px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold transition-all active:scale-[0.98] shadow-md shadow-indigo-950/20"
            >
              Add Manual Debt
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        
        {/* Receivables Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group glow-card-green">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-emerald-500/10 transition-colors"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">People Owing Me</span>
            <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl border border-emerald-500/20">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1 mt-3">
            <span className="text-2xl md:text-3xl font-extrabold tracking-tight font-display text-emerald-500">
              ₹{receivables.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Aggregate receivables from contacts</p>
          </div>
        </div>

        {/* Payables Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group glow-card-red">
          <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-rose-500/10 transition-colors"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">People I Owe</span>
            <div className="p-2 bg-rose-500/10 text-rose-500 rounded-xl border border-rose-500/20">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1 mt-3">
            <span className="text-2xl md:text-3xl font-extrabold tracking-tight font-display text-rose-500">
              ₹{payables.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Aggregate outstandings we owe</p>
          </div>
        </div>

        {/* Net Position Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group glow-card">
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-indigo-500/10 transition-colors"></div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Net Balance Position</span>
            <div className="p-2 bg-indigo-500/10 text-indigo-500 rounded-xl border border-indigo-500/20">
              <Scale className="w-5 h-5" />
            </div>
          </div>
          <div className="space-y-1 mt-3">
            <span className={`text-2xl md:text-3xl font-extrabold tracking-tight font-display ${netPosition >= 0 ? 'text-indigo-500' : 'text-rose-500'}`}>
              {netPosition < 0 ? '-' : ''}₹{Math.abs(netPosition).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Receivables minus Payables</p>
          </div>
        </div>

      </div>

      {/* Grid: Unconfirmed Matches & Recent Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Interactive Reconciliation Matches (Zero-trust user-controlled logic) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="space-y-4 flex-1">
            <div>
              <h3 className="font-bold text-base font-display">Unconfirmed Transactions ({unconfirmedTxs.length})</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Reconciliation matches needing confirmation. Tap to verify owner.</p>
            </div>

            {unconfirmedTxs.length === 0 ? (
              <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">All matched transactions confirmed</p>
              </div>
            ) : (
              <div className="space-y-3">
                {unconfirmedTxs.map((tx) => {
                  const matchedPerson = people.find(p => p.id === tx.linkedPersonId);
                  return (
                    <div 
                      key={tx.id} 
                      className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{tx.description}</span>
                          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${tx.type === 'CREDIT' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                            ₹{tx.amount}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Matched <strong className="text-indigo-400">{matchedPerson?.name}</strong> • Confidence: {tx.confidence}% ({tx.matchReason})
                        </p>
                      </div>

                      <div className="flex items-center space-x-1.5">
                        <button
                          onClick={() => confirmMatch(tx.id)}
                          title="Confirm Match"
                          className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 border border-emerald-500/20 rounded-lg active:scale-95 transition-all"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => unlinkTransaction(tx.id)}
                          title="Reject Link"
                          className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 rounded-lg active:scale-95 transition-all"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Recent Repayments Events */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <h3 className="font-bold text-base font-display mb-4">Recent Repayments</h3>
          
          {repayments.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 italic">
              No recent repayment matches found. Reconcile transactions to see payment histories.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {repayments.map((tx) => {
                const matchedPerson = people.find(p => p.id === tx.linkedPersonId);
                const debt = debts.find(d => d.id === tx.linkedDebtId);

                return (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{matchedPerson?.name}</span>
                        <span className="text-[10px] text-slate-400">{tx.date}</span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-xs">{debt?.description}</p>
                    </div>
                    <span className={`font-bold font-display ${tx.type === 'CREDIT' ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {tx.type === 'CREDIT' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>

      {/* Grid: Charts & Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Outstanding Debts By Contact (Custom SVG Chart) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm lg:col-span-2">
          <h3 className="font-bold text-base font-display mb-4">Outstanding Balances by Contact</h3>
          
          {personDebts.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400 italic border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No outstanding contact balances to display. Define contacts and register debts.
            </div>
          ) : (
            <div className="space-y-4">
              {personDebts.map((p, idx) => {
                const percentage = maxChartVal > 0 ? (Math.abs(p.amount) / maxChartVal) * 100 : 0;
                const isReceivable = p.amount >= 0;

                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-800 dark:text-slate-200">{p.name}</span>
                      <span className={isReceivable ? 'text-emerald-500' : 'text-rose-500'}>
                        {isReceivable ? 'Owes Me' : 'I Owe'} ₹{Math.abs(p.amount).toLocaleString('en-IN')}
                      </span>
                    </div>
                    {/* SVG bar representation */}
                    <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        style={{ width: `${percentage}%` }}
                        className={`h-full rounded-full transition-all duration-500 ${isReceivable ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gradient-to-r from-rose-500 to-pink-500'}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Ledger Statistics Summary */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <h3 className="font-bold text-base font-display mb-4">Debts Ledger Stats</h3>
          <div className="space-y-3">
            
            <div className="flex items-center justify-between text-xs p-3 bg-slate-50 dark:bg-slate-850/50 rounded-xl">
              <span className="flex items-center space-x-2 text-slate-500">
                <Clock className="w-4 h-4 text-amber-500" />
                <span>Pending Debts</span>
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200 font-display">{pendingCount}</span>
            </div>

            <div className="flex items-center justify-between text-xs p-3 bg-slate-50 dark:bg-slate-850/50 rounded-xl">
              <span className="flex items-center space-x-2 text-slate-500">
                <Percent className="w-4 h-4 text-indigo-500" />
                <span>Partially Settled</span>
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200 font-display">{partialCount}</span>
            </div>

            <div className="flex items-center justify-between text-xs p-3 bg-slate-50 dark:bg-slate-850/50 rounded-xl">
              <span className="flex items-center space-x-2 text-slate-500">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                <span>Fully Settled</span>
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200 font-display">{settledCount}</span>
            </div>

            {/* Largest Debt Snippet */}
            {largestDebt && largestDebtPerson && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 mt-4 bg-rose-500/5 border-rose-500/10">
                <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider block">Largest Outstanding exposure</span>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{largestDebtPerson.name}</span>
                  <span className="text-sm font-bold text-rose-500 font-display">₹{largestDebt.outstandingAmount.toLocaleString('en-IN')}</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1 truncate">{largestDebt.description}</p>
              </div>
            )}

          </div>
        </div>

      </div>

    </div>
  );
};
