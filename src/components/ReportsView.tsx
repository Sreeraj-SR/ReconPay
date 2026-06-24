import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { exportToCSV, exportToPDF } from '../utils/export';
import { 
  FilePieChart, 
  ArrowDownToLine, 
  Table, 
  Users, 
  CircleDollarSign, 
  Split, 
  Receipt,
  FileText,
  AlertCircle
} from 'lucide-react';

type ReportType = 'OWING_ME' | 'I_OWE' | 'OUTSTANDING_DEBT' | 'GROUP_DEBT' | 'TRANSACTIONS';

export const ReportsView: React.FC = () => {
  const transactions = useAppStore(state => state.transactions);
  const people = useAppStore(state => state.people);
  const debts = useAppStore(state => state.debts);
  const groups = useAppStore(state => state.groups);

  const [activeReport, setActiveReport] = useState<ReportType>('OWING_ME');

  const reportTabs = [
    { id: 'OWING_ME', label: 'People Owing Me', icon: Users, desc: 'Contact ledger receivables' },
    { id: 'I_OWE', label: 'People I Owe', icon: Users, desc: 'Contact ledger payables' },
    { id: 'OUTSTANDING_DEBT', label: 'Outstanding Debts', icon: CircleDollarSign, desc: 'All pending/partial debts' },
    { id: 'GROUP_DEBT', label: 'Group Debts Split', icon: Split, desc: 'Group expense splitting stats' },
    { id: 'TRANSACTIONS', label: 'Transaction Audit', icon: Receipt, desc: 'Raw normalized transaction history' },
  ] as const;

  // 1. Generate Report Data dynamically
  const reportData = useMemo(() => {
    switch (activeReport) {
      case 'OWING_ME': {
        const headers = ['Contact Name', 'Aliases', 'Total Debts Logged', 'Outstanding Receivable'];
        const rows = people.map(p => {
          const personDebts = debts.filter(d => d.personId === p.id && d.direction === 'OWE_ME');
          const totalOutstanding = personDebts.reduce((sum, d) => sum + d.outstandingAmount, 0);
          return {
            name: p.name,
            aliases: p.aliases.join(', '),
            count: String(personDebts.length),
            outstanding: `INR ${totalOutstanding.toLocaleString('en-IN')}`,
            rawOutstanding: totalOutstanding
          };
        }).filter(p => p.rawOutstanding > 0);

        return {
          title: 'People Owing Me Report',
          headers,
          rows: rows.map(r => [r.name, r.aliases, r.count, r.outstanding]),
          rawRows: rows
        };
      }
      case 'I_OWE': {
        const headers = ['Contact Name', 'Aliases', 'Total Debts Logged', 'Outstanding Payable'];
        const rows = people.map(p => {
          const personDebts = debts.filter(d => d.personId === p.id && d.direction === 'I_OWE');
          const totalOutstanding = personDebts.reduce((sum, d) => sum + d.outstandingAmount, 0);
          return {
            name: p.name,
            aliases: p.aliases.join(', '),
            count: String(personDebts.length),
            outstanding: `INR ${totalOutstanding.toLocaleString('en-IN')}`,
            rawOutstanding: totalOutstanding
          };
        }).filter(p => p.rawOutstanding > 0);

        return {
          title: 'People I Owe Report',
          headers,
          rows: rows.map(r => [r.name, r.aliases, r.count, r.outstanding]),
          rawRows: rows
        };
      }
      case 'OUTSTANDING_DEBT': {
        const headers = ['Description', 'Contact', 'Direction', 'Original Amount', 'Settled Amount', 'Outstanding Balance', 'Date'];
        const rows = debts.filter(d => d.status !== 'SETTLED').map(d => {
          const contact = people.find(p => p.id === d.personId);
          return [
            d.description,
            contact?.name || 'Unknown',
            d.direction === 'OWE_ME' ? 'They Owe Me' : 'I Owe Them',
            `INR ${d.originalAmount}`,
            `INR ${d.settledAmount}`,
            `INR ${d.outstandingAmount}`,
            d.creationDate
          ];
        });

        return {
          title: 'Outstanding Debts Report',
          headers,
          rows,
          rawRows: rows
        };
      }
      case 'GROUP_DEBT': {
        const headers = ['Group Name', 'Members Count', 'Total Expense', 'Settled Portion', 'Outstanding Portion', 'Status'];
        const rows = groups.map(g => [
          g.name,
          String(g.members.length),
          `INR ${g.totalAmount}`,
          `INR ${g.settledAmount}`,
          `INR ${g.outstandingAmount}`,
          g.status
        ]);

        return {
          title: 'Group Debts Split Report',
          headers,
          rows,
          rawRows: rows
        };
      }
      case 'TRANSACTIONS': {
        const headers = ['Date', 'Description', 'Bank', 'Amount', 'Type', 'Matched Contact', 'Status'];
        const rows = transactions.map(t => {
          const contact = people.find(p => p.id === t.linkedPersonId);
          return [
            t.date,
            t.description,
            t.sourceBank,
            `INR ${t.amount}`,
            t.type === 'CREDIT' ? 'Received' : 'Paid',
            contact?.name || 'None',
            t.isConfirmed ? 'Confirmed' : t.linkedPersonId ? 'Auto-Matched' : 'Unmatched'
          ];
        });

        return {
          title: 'Transaction Audit Log',
          headers,
          rows,
          rawRows: rows
        };
      }
      default:
        return { title: '', headers: [], rows: [], rawRows: [] };
    }
  }, [activeReport, people, debts, groups, transactions]);

  // 2. Export Triggers
  const handleCSVExport = () => {
    const time = new Date().toISOString().substring(0, 10);
    const fileName = `ReconPay_${activeReport.toLowerCase()}_report_${time}`;
    exportToCSV(reportData.headers, reportData.rows, fileName);
  };

  const handlePDFExport = () => {
    const time = new Date().toISOString().substring(0, 10);
    const fileName = `ReconPay_${activeReport.toLowerCase()}_report_${time}`;
    exportToPDF(reportData.title, reportData.headers, reportData.rows, fileName);
  };

  const hasData = reportData.rows.length > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
      
      {/* Report Selection Sidebar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <h3 className="font-bold text-base font-display">Report Types</h3>
          <p className="text-xs text-slate-500">Select reporting criteria.</p>
        </div>

        <div className="space-y-1.5 flex flex-row lg:flex-col overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0 gap-2 lg:gap-0">
          {reportTabs.map((tab) => {
            const TabIcon = tab.icon;
            const isActive = activeReport === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveReport(tab.id)}
                className={`
                  w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-all shrink-0 active:scale-[0.98]
                  ${isActive 
                    ? 'bg-indigo-500/10 text-indigo-650 dark:text-indigo-400 border border-indigo-550/20' 
                    : 'text-slate-650 dark:text-slate-450 hover:bg-slate-50 dark:hover:bg-slate-850 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'}
                `}
              >
                <TabIcon className="w-4.5 h-4.5 shrink-0" />
                <div className="hidden lg:block">
                  <span className="block font-bold">{tab.label}</span>
                  <span className="text-[10px] text-slate-400 font-medium block truncate max-w-[160px]">{tab.desc}</span>
                </div>
                <span className="lg:hidden font-bold">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Report View Panel */}
      <div className="lg:col-span-3 space-y-6">
        
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-5">
          
          {/* Header Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-850 pb-4">
            <div>
              <h3 className="font-bold text-lg font-display text-slate-850 dark:text-slate-100">{reportData.title}</h3>
              <p className="text-xs text-slate-400 font-medium">Record preview log. Output downloadable.</p>
            </div>
            
            {hasData && (
              <div className="flex space-x-2 w-full sm:w-auto">
                <button
                  onClick={handleCSVExport}
                  className="flex-1 sm:flex-none px-4 py-2 border border-slate-200 dark:border-slate-850 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-850 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button
                  onClick={handlePDFExport}
                  className="flex-1 sm:flex-none px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-indigo-500/20"
                >
                  <FileText className="w-3.5 h-3.5" /> Download PDF
                </button>
              </div>
            )}
          </div>

          {/* Grid Preview list */}
          {!hasData ? (
            <div className="py-20 text-center border-2 border-dashed border-slate-200 dark:border-slate-850 rounded-2xl space-y-3">
              <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">No Data Available for Report</h4>
                <p className="text-slate-400 text-xs max-w-xs mx-auto">
                  Ensure statements are uploaded and active contact debts are registered to compile this summary report.
                </p>
              </div>
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="max-h-[420px] overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 font-bold text-slate-550 dark:text-slate-400 uppercase tracking-wider">
                    <tr>
                      {reportData.headers.map((h, i) => (
                        <th key={i} className="p-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150 dark:divide-slate-850 font-medium">
                    {reportData.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20">
                        {row.map((cell, i) => (
                          <td key={i} className="p-3 text-slate-700 dark:text-slate-350">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>

      </div>

    </div>
  );
};
