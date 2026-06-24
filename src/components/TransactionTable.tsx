import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { parseNLPQuery } from '../utils/nlpQuery';
import type { Transaction } from '../types';
import { 
  useReactTable, 
  getCoreRowModel, 
  getPaginationRowModel, 
  getSortedRowModel,
  flexRender
} from '@tanstack/react-table';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import { 
  Search, 
  Filter, 
  ArrowUpDown, 
  UserPlus, 
  Link, 
  X, 
  Store, 
  Check, 
  Building2,
  Calendar,
  AlertCircle
} from 'lucide-react';

export const TransactionTable: React.FC = () => {
  const transactions = useAppStore(state => state.transactions);
  const people = useAppStore(state => state.people);
  const debts = useAppStore(state => state.debts);
  
  const filters = useAppStore(state => state.filters);
  const setFilters = useAppStore(state => state.setFilters);
  const resetFilters = useAppStore(state => state.resetFilters);
  
  const linkTransaction = useAppStore(state => state.linkTransactionToPerson);
  const linkTransactionToDebt = useAppStore(state => state.linkTransactionToDebt);
  const confirmMatch = useAppStore(state => state.confirmTransactionMatch);
  const unlinkTransaction = useAppStore(state => state.unlinkTransaction);
  const addPerson = useAppStore(state => state.addPerson);

  const [sorting, setSorting] = useState<SortingState>([]);
  const [searchInput, setSearchInput] = useState<string>('');
  const [nlpNotice, setNlpNotice] = useState<string | null>(null);
  
  // Modal for manual linking
  const [activeLinkTxId, setActiveLinkTxId] = useState<string | null>(null);
  const [linkingPersonId, setLinkingPersonId] = useState<string>('');
  const [linkingDebtId, setLinkingDebtId] = useState<string>('');

  // Bulk selection
  const [selectedTxIds, setSelectedTxIds] = useState<Record<string, boolean>>({});

  // 1. Process NLP queries on input submit/change
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) {
      resetFilters();
      setNlpNotice(null);
      return;
    }

    const nlpFilters = parseNLPQuery(searchInput, people);
    if (nlpFilters) {
      setFilters(nlpFilters);
      
      // Build a friendly text describing what filter is active
      const filterParts: string[] = [];
      if (nlpFilters.peopleIds && nlpFilters.peopleIds.length > 0) {
        const names = nlpFilters.peopleIds.map(id => people.find(p => p.id === id)?.name).join(', ');
        filterParts.push(`Contact: ${names}`);
      }
      if (nlpFilters.minAmount !== undefined) {
        filterParts.push(`Amount > ₹${nlpFilters.minAmount}`);
      }
      if (nlpFilters.status && nlpFilters.status !== 'ALL') {
        filterParts.push(`Status: ${nlpFilters.status}`);
      }
      if (nlpFilters.direction && nlpFilters.direction !== 'ALL') {
        filterParts.push(`Type: ${nlpFilters.direction === 'OWE_ME' ? 'Received (Owing Me)' : 'Paid (I Owe)'}`);
      }
      if (nlpFilters.includeMerchants !== undefined) {
        filterParts.push(nlpFilters.includeMerchants ? 'Include Merchants' : 'Exclude Merchants');
      }

      setNlpNotice(`NLP Smart Filter: ${filterParts.join(' | ')}`);
    } else {
      setNlpNotice(null);
      // Fallback: standard description/text filter
      setFilters({ peopleIds: [] }); // reset people filter
    }
  };

  // Clear NLP filters
  const handleClearNLP = () => {
    resetFilters();
    setSearchInput('');
    setNlpNotice(null);
  };

  // 2. Filter transaction rows based on UI filter state
  const filteredData = useMemo(() => {
    return transactions.filter(tx => {
      // Merchant Filter: Off by default (meaning we hide merchants if includeMerchants is false)
      if (!filters.includeMerchants && tx.merchantFlag) {
        return false;
      }

      // People Filter
      if (filters.peopleIds.length > 0) {
        if (!tx.linkedPersonId || !filters.peopleIds.includes(tx.linkedPersonId)) {
          return false;
        }
      }

      // Min Amount Filter
      if (filters.minAmount !== null && tx.amount < filters.minAmount) {
        return false;
      }

      // Direction Filter (Credits vs Debits)
      if (filters.direction !== 'ALL') {
        const expectedType = filters.direction === 'OWE_ME' ? 'CREDIT' : 'DEBIT';
        if (tx.type !== expectedType) {
          return false;
        }
      }

      // Status Filter
      if (filters.status !== 'ALL') {
        if (tx.linkedDebtId) {
          const debt = debts.find(d => d.id === tx.linkedDebtId);
          if (debt && debt.status !== filters.status) {
            return false;
          }
        } else {
          return false;
        }
      }

      // Text search fallback (if NLP didn't override, match keywords in description/reference)
      if (searchInput && !nlpNotice) {
        const text = searchInput.toLowerCase();
        const descMatch = tx.description.toLowerCase().includes(text);
        const refMatch = tx.referenceNumber?.toLowerCase().includes(text) || false;
        const bankMatch = tx.sourceBank.toLowerCase().includes(text);
        const amountMatch = String(tx.amount).includes(text);
        if (!descMatch && !refMatch && !bankMatch && !amountMatch) {
          return false;
        }
      }

      return true;
    });
  }, [transactions, filters, searchInput, nlpNotice, debts]);

  // 3. Manual linking handlers
  const openLinkModal = (txId: string) => {
    const tx = transactions.find(t => t.id === txId);
    setActiveLinkTxId(txId);
    setLinkingPersonId(tx?.linkedPersonId || '');
    setLinkingDebtId(tx?.linkedDebtId || '');
  };

  const saveManualLink = () => {
    if (!activeLinkTxId) return;

    if (!linkingPersonId) {
      // Unlink
      unlinkTransaction(activeLinkTxId);
    } else {
      // Link to person
      linkTransaction(activeLinkTxId, linkingPersonId, 100, 'Manually Linked', true);
      // Link to debt if specified
      if (linkingDebtId) {
        linkTransactionToDebt(activeLinkTxId, linkingDebtId);
      } else {
        linkTransactionToDebt(activeLinkTxId, undefined);
      }
    }

    setActiveLinkTxId(null);
    setLinkingPersonId('');
    setLinkingDebtId('');
  };

  // Quick helper: create contact directly from narration
  const handleQuickCreateContact = (tx: Transaction) => {
    // Extract potential name from narration
    // e.g. "UPI/Rahul Kumar/123..." -> Rahul Kumar
    let name = 'New Contact';
    const cleanDesc = tx.description.replace(/BY TRANSFER|TO TRANSFER|UPI|TRANSFER|TO|BY|\/|-/gi, ' ').trim();
    const parts = cleanDesc.split(/\s+/).filter(p => p.length > 2 && isNaN(Number(p)));
    if (parts.length > 0) {
      name = parts.slice(0, 2).join(' ');
    }

    const aliasList: string[] = [];
    // Extract VPA/UPI ID
    const vpaMatch = tx.description.match(/[a-zA-Z0-9.\-_]+@[a-zA-Z0-9]+/);
    if (vpaMatch) aliasList.push(vpaMatch[0]);

    // Create the contact
    const newId = addPerson(name, aliasList);
    // Link transaction
    linkTransaction(tx.id, newId, 100, 'Linked to newly created contact', true);
    alert(`Created contact "${name}" and linked to this transaction.`);
  };

  // 4. Define TanStack Table Columns
  const columns = useMemo<ColumnDef<Transaction>[]>(() => [
    {
      accessorKey: 'date',
      header: 'Date',
      cell: info => info.getValue(),
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: info => {
        const tx = info.row.original;
        return (
          <div className="max-w-md truncate" title={tx.description}>
            {tx.merchantFlag && (
              <span className="inline-flex items-center text-[9px] font-bold text-amber-500 mr-2 uppercase px-1 rounded bg-amber-500/10 border border-amber-500/15">
                <Store className="w-3 h-3 mr-0.5 shrink-0" /> Merchant
              </span>
            )}
            <span className="font-medium text-slate-800 dark:text-slate-200">{tx.description}</span>
            {tx.referenceNumber && (
              <span className="block text-[10px] text-slate-400 font-mono mt-0.5">Ref: {tx.referenceNumber}</span>
            )}
          </div>
        );
      }
    },
    {
      accessorKey: 'sourceBank',
      header: 'Bank',
      cell: info => (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold">
          <Building2 className="w-3.5 h-3.5 text-slate-500" />
          {info.getValue() as string}
        </span>
      )
    },
    {
      accessorKey: 'amount',
      header: 'Amount',
      cell: info => {
        const amt = info.getValue() as number;
        return (
          <span className="font-extrabold tracking-tight font-display text-sm">
            ₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        );
      }
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: info => {
        const type = info.getValue() as string;
        return (
          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider ${type === 'CREDIT' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'}`}>
            {type === 'CREDIT' ? 'Received' : 'Paid'}
          </span>
        );
      }
    },
    {
      id: 'linkedContact',
      header: 'Linked Contact',
      cell: info => {
        const tx = info.row.original;
        const matchedPerson = people.find(p => p.id === tx.linkedPersonId);

        if (matchedPerson) {
          return (
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5 text-left">
                <span className="font-semibold text-slate-800 dark:text-slate-100 block">{matchedPerson.name}</span>
                {!tx.isConfirmed && (
                  <span className="text-[10px] text-amber-500 font-bold block">Unconfirmed ({tx.confidence}%)</span>
                )}
              </div>
              <button 
                onClick={() => openLinkModal(tx.id)}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-850 rounded text-slate-500 dark:text-slate-400"
                title="Change Link"
              >
                <Link className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        }

        return (
          <div className="flex items-center space-x-2">
            <button 
              onClick={() => openLinkModal(tx.id)}
              className="px-2 py-1 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-indigo-500 rounded-lg font-semibold text-[10px] flex items-center gap-1 active:scale-95 transition-all"
            >
              <Link className="w-3 h-3" /> Link
            </button>
            <button 
              onClick={() => handleQuickCreateContact(tx)}
              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 rounded-lg font-semibold text-[10px] flex items-center gap-1 active:scale-95 transition-all border border-slate-200/50 dark:border-slate-800/50"
              title="Quick Create Person"
            >
              <UserPlus className="w-3 h-3" /> Add
            </button>
          </div>
        );
      }
    }
  ], [people]);

  // TanStack table setup
  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 15,
      }
    }
  });

  // Debts related to active person
  const activePersonDebts = useMemo(() => {
    if (!linkingPersonId) return [];
    return debts.filter(d => d.personId === linkingPersonId && d.status !== 'SETTLED');
  }, [linkingPersonId, debts]);

  return (
    <div className="space-y-6">
      
      {/* Search and Filters Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        
        {/* NLP Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex items-center space-x-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3.5 w-4.5 h-4.5 text-slate-500 dark:text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Query: 'Show Rahul balance', 'Show debts above 5000', 'repayments from Rahul'..."
              className="w-full pl-10.5 pr-4 py-3.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 focus:border-indigo-500 rounded-xl text-sm focus:outline-none transition-all placeholder-slate-500 font-medium text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-3.5 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-sm font-semibold active:scale-[0.98] transition-all shadow-md shadow-indigo-950/10 border border-indigo-500/25 cursor-pointer"
          >
            Run Query
          </button>
        </form>

        {/* NLP notice banner */}
        {nlpNotice && (
          <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-xl text-xs">
            <span className="flex items-center gap-1.5 font-semibold">
              <Check className="w-4 h-4 shrink-0" />
              {nlpNotice}
            </span>
            <button 
              onClick={handleClearNLP}
              className="p-1 hover:bg-emerald-500/20 rounded text-emerald-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Manual Filters controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          
          <div className="flex flex-wrap items-center gap-2">
            
            {/* Merchant Toggle */}
            <button
              onClick={() => setFilters({ includeMerchants: !filters.includeMerchants })}
              className={`
                px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border active:scale-95 transition-all
                ${filters.includeMerchants 
                  ? 'bg-amber-500/10 text-amber-500 border-amber-500/30' 
                  : 'bg-slate-100 dark:bg-slate-850 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'}
              `}
            >
              <Store className="w-3.5 h-3.5" />
              <span>Include Merchant Payments ({filters.includeMerchants ? 'ON' : 'OFF'})</span>
            </button>

            {/* Direction Filter Dropdown */}
            <select
              value={filters.direction}
              onChange={(e) => setFilters({ direction: e.target.value as any })}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-350 rounded-xl text-xs font-semibold outline-none focus:border-indigo-500 transition-colors"
            >
              <option value="ALL">All Transactions</option>
              <option value="OWE_ME">Received (Owing Me)</option>
              <option value="I_OWE">Paid (I Owe)</option>
            </select>

            {/* Bank Filter Dropdown */}
            <select
              value={filters.status}
              onChange={(e) => setFilters({ status: e.target.value as any })}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-350 rounded-xl text-xs font-semibold outline-none focus:border-indigo-500 transition-colors"
            >
              <option value="ALL">All Debts Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PARTIALLY_SETTLED">Partially Settled</option>
              <option value="SETTLED">Settled</option>
            </select>

            {(filters.peopleIds.length > 0 || filters.minAmount !== null || filters.direction !== 'ALL' || filters.status !== 'ALL' || filters.includeMerchants) && (
              <button 
                onClick={handleClearNLP}
                className="px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 rounded-xl text-xs font-semibold border border-rose-500/25 active:scale-95 transition-all"
              >
                Reset Filters
              </button>
            )}

          </div>

          <span className="text-xs text-slate-500 font-medium">
            Showing {filteredData.length} of {transactions.length} rows
          </span>
        </div>

      </div>

      {/* Main Grid View */}
      {transactions.length === 0 ? (
        <div className="py-20 text-center border-2 border-dashed border-slate-200 dark:border-slate-850 rounded-2xl space-y-4">
          <AlertCircle className="w-12 h-12 text-slate-500 mx-auto" />
          <div className="space-y-1">
            <h4 className="font-bold text-lg">No Statement Loaded</h4>
            <p className="text-slate-400 text-xs max-w-sm mx-auto">
              Please upload a statement PDF first via the Import wizard to analyze transactions.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800">
                {table.getHeaderGroups().map(headerGroup => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map(header => (
                      <th 
                        key={header.id} 
                        className="p-4 font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer hover:bg-slate-100/50 dark:hover:bg-slate-850 transition-colors"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <div className="flex items-center space-x-1.5 select-none">
                          <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                          {header.column.getCanSort() && <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />}
                        </div>
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                {table.getRowModel().rows.map(row => (
                  <tr key={row.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/30 transition-colors">
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id} className="p-4 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="p-4 border-t border-slate-100 dark:border-slate-850 flex items-center justify-between text-xs gap-3">
            <div className="flex items-center space-x-2">
              <span className="text-slate-500 font-medium">Page</span>
              <strong className="font-bold text-slate-800 dark:text-slate-200">
                {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
              </strong>
            </div>
            
            <div className="flex items-center space-x-2">
              <button
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>
              <button
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          </div>

        </div>
      )}

      {/* Manual Link Modal */}
      {activeLinkTxId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-5 py-4 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500">Link Transaction to Contact</h3>
              <button 
                onClick={() => setActiveLinkTxId(null)}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Select Person */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Choose Contact</label>
                <select
                  value={linkingPersonId}
                  onChange={(e) => {
                    setLinkingPersonId(e.target.value);
                    setLinkingDebtId(''); // reset debt link on person change
                  }}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="">-- Select Contact / Unlink --</option>
                  {people.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              {/* Select Debt (Optional) */}
              {linkingPersonId && activePersonDebts.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Associate with Debt (Optional)</label>
                  <select
                    value={linkingDebtId}
                    onChange={(e) => setLinkingDebtId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">-- No Debt Link (General History) --</option>
                    {activePersonDebts.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.description} (Outstanding: ₹{d.outstandingAmount})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {linkingPersonId && activePersonDebts.length === 0 && (
                <p className="text-[10px] text-amber-500 bg-amber-500/10 border border-amber-500/25 p-2 rounded-lg font-medium">
                  Note: This contact has no pending debts. Linking will associate this transaction with their history log.
                </p>
              )}

              <div className="flex space-x-3 pt-2">
                <button
                  onClick={() => setActiveLinkTxId(null)}
                  className="flex-1 px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-500 rounded-xl text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={saveManualLink}
                  className="flex-1 px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold shadow-md active:scale-95"
                >
                  Save Association
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
