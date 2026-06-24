import React, { useState, useEffect } from 'react';
import { useAppStore } from './store/useAppStore';
import { Disclaimer } from './components/Disclaimer';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { TransactionTable } from './components/TransactionTable';
import { UploadWizard } from './components/UploadWizard';
import { PeopleManager } from './components/PeopleManager';
import { DebtTracker } from './components/DebtTracker';
import { GroupTracker } from './components/GroupTracker';
import { ReportsView } from './components/ReportsView';
import { FileSpreadsheet, Import } from 'lucide-react';

export const App: React.FC = () => {
  const disclaimerAccepted = useAppStore(state => state.disclaimerAccepted);
  const currentView = useAppStore(state => state.currentView);
  const transactions = useAppStore(state => state.transactions);

  // Sub-navigation state for transactions tab
  const [transactionTab, setTransactionTab] = useState<'LIST' | 'IMPORT'>('IMPORT');

  useEffect(() => {
    if (transactions.length > 0) {
      setTransactionTab('LIST');
    } else {
      setTransactionTab('IMPORT');
    }
  }, [transactions.length]);

  // Tab warning logic (zero-persistence protection)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (transactions.length > 0) {
        e.preventDefault();
        e.returnValue = 'ReconPay is a zero-persistence application. Reloading or closing the tab will permanently wipe all statement records and contacts from browser memory.';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [transactions]);

  // Gated by disclaimer agreement first
  if (!disclaimerAccepted) {
    return <Disclaimer />;
  }

  // Render view depending on sidebar state
  const renderActiveView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard />;
      case 'transactions':
        return (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight font-display">Statement Analysis</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">Upload statement PDFs and index transaction entries.</p>
              </div>
              
              <div className="flex space-x-2">
                <button
                  onClick={() => setTransactionTab('LIST')}
                  className={`
                    px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all
                    ${transactionTab === 'LIST' 
                      ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20' 
                      : 'bg-slate-100 dark:bg-slate-850 text-slate-600 dark:text-slate-400 border border-slate-200/50 dark:border-slate-800/50'}
                  `}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Audit Ledger</span>
                </button>
                <button
                  onClick={() => setTransactionTab('IMPORT')}
                  className={`
                    px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all
                    ${transactionTab === 'IMPORT' 
                      ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20' 
                      : 'bg-slate-100 dark:bg-slate-850 text-slate-600 dark:text-slate-400 border border-slate-200/50 dark:border-slate-800/50'}
                  `}
                >
                  <Import className="w-3.5 h-3.5" />
                  <span>Import Statement</span>
                </button>
              </div>
            </div>
            
            {transactionTab === 'LIST' ? <TransactionTable /> : <UploadWizard />}
          </div>
        );
      case 'people':
        return <PeopleManager />;
      case 'debts':
        return <DebtTracker />;
      case 'groups':
        return <GroupTracker />;
      case 'reports':
        return <ReportsView />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <Layout>
      {renderActiveView()}
    </Layout>
  );
};

export default App;
