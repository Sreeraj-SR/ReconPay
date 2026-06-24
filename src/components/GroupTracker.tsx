import React, { useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import type { Group } from '../types';
import { 
  Plus, 
  Trash2, 
  Users, 
  Split, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  X,
  PlusCircle,
  MinusCircle
} from 'lucide-react';

export const GroupTracker: React.FC = () => {
  const people = useAppStore(state => state.people);
  const groups = useAppStore(state => state.groups);
  const transactions = useAppStore(state => state.transactions);
  
  const addGroup = useAppStore(state => state.addGroup);
  const deleteGroup = useAppStore(state => state.deleteGroup);

  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [groupName, setGroupName] = useState<string>('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [totalAmount, setTotalAmount] = useState<string>('');
  const [splitType, setSplitType] = useState<'EQUAL' | 'CUSTOM'>('EQUAL');
  const [customShares, setCustomShares] = useState<Record<string, string>>({}); // personId -> amount

  const [formError, setFormError] = useState<string | null>(null);

  const handleMemberToggle = (personId: string) => {
    setSelectedMemberIds(prev => {
      const exists = prev.includes(personId);
      if (exists) {
        const next = prev.filter(id => id !== personId);
        // Clean custom share
        const nextShares = { ...customShares };
        delete nextShares[personId];
        setCustomShares(nextShares);
        return next;
      } else {
        return [...prev, personId];
      }
    });
  };

  const handleCustomShareChange = (personId: string, value: string) => {
    setCustomShares(prev => ({
      ...prev,
      [personId]: value
    }));
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!groupName.trim() || selectedMemberIds.length === 0 || !totalAmount) {
      setFormError('Please fill out all required fields.');
      return;
    }

    const total = parseFloat(totalAmount);
    if (isNaN(total) || total <= 0) {
      setFormError('Total amount must be a positive number.');
      return;
    }

    const finalShares: Record<string, number> = {};

    if (splitType === 'EQUAL') {
      const share = total / selectedMemberIds.length;
      selectedMemberIds.forEach(id => {
        finalShares[id] = parseFloat(share.toFixed(2));
      });
    } else {
      let sum = 0;
      for (const id of selectedMemberIds) {
        const shareVal = parseFloat(customShares[id] || '0');
        if (isNaN(shareVal) || shareVal < 0) {
          setFormError('Custom shares must be valid non-negative numbers.');
          return;
        }
        finalShares[id] = shareVal;
        sum += shareVal;
      }
      
      // Allow minor floating point difference (e.g. 0.05 tolerance)
      if (Math.abs(sum - total) > 0.05) {
        setFormError(`Custom shares total (₹${sum}) does not equal the group total amount (₹${total}).`);
        return;
      }
    }

    addGroup(groupName.trim(), selectedMemberIds, total, finalShares);

    // Reset Form
    setGroupName('');
    setSelectedMemberIds([]);
    setTotalAmount('');
    setSplitType('EQUAL');
    setCustomShares({});
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight font-display">Group Splitter</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Manage shared event expenditures, calculate split balances, and record payments.</p>
        </div>
        
        {people.length > 0 && (
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all shadow-md shadow-indigo-950/10 cursor-pointer"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddForm ? 'Close Editor' : 'Create Split Group'}</span>
          </button>
        )}
      </div>

      {/* Warning if no contacts */}
      {people.length === 0 && (
        <div className="flex items-center space-x-3 p-4 bg-amber-500/10 border border-amber-500/20 text-amber-500 rounded-xl text-xs">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <div>
            <span className="font-bold block">No Contacts Created Yet</span>
            <span className="font-medium text-slate-400 block mt-0.5">Please create at least one contact in the People manager before configuring split groups.</span>
          </div>
        </div>
      )}

      {/* Create Group Form */}
      {showAddForm && people.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm max-w-xl animate-in fade-in duration-200">
          <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 mb-4">Create Split Group</h3>
          
          <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
            
            {formError && (
              <div className="flex items-center space-x-2 text-rose-500 bg-rose-500/10 border border-rose-500/20 px-3 py-2.5 rounded-lg">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Group Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Goa Trip 2026, Room Rent"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Amount (INR)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  placeholder="e.g. 15000"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:border-indigo-500 transition-colors font-semibold"
                />
              </div>

            </div>

            {/* Select Members Checklist */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Group Members</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-32 overflow-y-auto border border-slate-150 dark:border-slate-800 p-2.5 rounded-xl">
                {people.map(p => {
                  const isSelected = selectedMemberIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleMemberToggle(p.id)}
                      className={`
                        p-2 border rounded-xl font-semibold flex items-center justify-between text-left active:scale-[0.98] transition-all
                        ${isSelected 
                          ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-500' 
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-850 text-slate-500'}
                      `}
                    >
                      <span className="truncate">{p.name}</span>
                      {isSelected ? <MinusCircle className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Split Type Selector */}
            {selectedMemberIds.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center space-x-4">
                  <label className="flex items-center space-x-1.5 cursor-pointer font-semibold">
                    <input
                      type="radio"
                      checked={splitType === 'EQUAL'}
                      onChange={() => setSplitType('EQUAL')}
                      className="accent-indigo-650"
                    />
                    <span>Equal Split</span>
                  </label>
                  <label className="flex items-center space-x-1.5 cursor-pointer font-semibold">
                    <input
                      type="radio"
                      checked={splitType === 'CUSTOM'}
                      onChange={() => setSplitType('CUSTOM')}
                      className="accent-indigo-650"
                    />
                    <span>Custom Share Splits</span>
                  </label>
                </div>

                {/* Custom Split input list */}
                {splitType === 'CUSTOM' && (
                  <div className="space-y-2 border border-slate-150 dark:border-slate-800 p-3 rounded-xl max-h-40 overflow-y-auto">
                    {selectedMemberIds.map(memberId => {
                      const member = people.find(p => p.id === memberId);
                      return (
                        <div key={memberId} className="flex items-center justify-between gap-3">
                          <span className="font-bold text-slate-800 dark:text-slate-350">{member?.name}</span>
                          <div className="relative w-28">
                            <span className="absolute left-2.5 top-2.5 text-slate-400">₹</span>
                            <input
                              type="number"
                              required
                              placeholder="0"
                              value={customShares[memberId] || ''}
                              onChange={(e) => handleCustomShareChange(memberId, e.target.value)}
                              className="w-full pl-6 pr-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-850 rounded-lg outline-none focus:border-indigo-500 font-semibold text-right"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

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
                Log Split Group
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Groups Grid View */}
      {groups.length === 0 ? (
        <div className="py-20 text-center border-2 border-dashed border-slate-200 dark:border-slate-850 rounded-2xl space-y-4">
          <Split className="w-12 h-12 text-slate-500 mx-auto animate-pulse" />
          <div className="space-y-1">
            <h4 className="font-bold text-lg">No Active Split Groups</h4>
            <p className="text-slate-400 text-xs max-w-sm mx-auto">
              No shared groups found. Create a split group to divide trip bills or room rents among multiple contacts.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groups.map((group) => {
            const progress = group.totalAmount > 0 
              ? (group.settledAmount / group.totalAmount) * 100 
              : 0;

            return (
              <div 
                key={group.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4 hover:border-slate-350 dark:hover:border-slate-700/80 transition-colors"
              >
                
                {/* Header info */}
                <div className="flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <span className="font-bold text-slate-800 dark:text-slate-100 block truncate text-sm">{group.name}</span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 font-medium">
                      <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5 text-indigo-400" /> {group.members.length} members</span>
                    </div>
                  </div>

                  <button
                    onClick={() => deleteGroup(group.id)}
                    className="p-1.5 hover:bg-rose-500/10 rounded-lg text-slate-400 hover:text-rose-500 shrink-0"
                    title="Wipe Split Group"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
                    <span>Settlement Progression</span>
                    <span>{Math.floor(progress)}% Paid</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      style={{ width: `${Math.min(100, progress)}%` }}
                      className="h-full bg-gradient-to-r from-indigo-500 to-indigo-600 rounded-full"
                    />
                  </div>
                </div>

                {/* Split details per person */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Individual Share Breakdown</span>
                  <div className="space-y-1 text-[10px] border border-slate-150 dark:border-slate-800 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-850/50">
                    {group.members.map((memberId) => {
                      const member = people.find(p => p.id === memberId);
                      const shareVal = group.shares[memberId] || 0;
                      
                      return (
                        <div key={memberId} className="flex justify-between items-center py-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-350">{member?.name || 'Deleted'}</span>
                          <span className="font-mono text-slate-800 dark:text-slate-200">Share: ₹{shareVal.toLocaleString('en-IN')}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Summary amounts */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs pt-2 border-t border-slate-100 dark:border-slate-850">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-450 block">Total cost</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">₹{group.totalAmount}</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-455 block">Settled</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">₹{group.settledAmount}</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-460 block">Outstanding</span>
                    <span className={`font-bold ${group.outstandingAmount > 0 ? 'text-indigo-400' : 'text-slate-400'}`}>
                      ₹{group.outstandingAmount}
                    </span>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};
