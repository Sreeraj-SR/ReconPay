import { create } from 'zustand';
import type { Transaction, Person, Debt, Group } from '../types';

interface Filters {
  peopleIds: string[];
  minAmount: number | null;
  direction: 'ALL' | 'OWE_ME' | 'I_OWE';
  status: 'ALL' | 'SETTLED' | 'PARTIALLY_SETTLED' | 'PENDING';
  dateRange: { start: string | null; end: string | null };
  includeMerchants: boolean;
}

interface AppStore {
  disclaimerAccepted: boolean;
  transactions: Transaction[];
  people: Person[];
  debts: Debt[];
  groups: Group[];
  currentView: 'dashboard' | 'transactions' | 'people' | 'debts' | 'groups' | 'reports';
  searchQuery: string;
  filters: Filters;

  // Actions
  setDisclaimerAccepted: (accepted: boolean) => void;
  setCurrentView: (view: 'dashboard' | 'transactions' | 'people' | 'debts' | 'groups' | 'reports') => void;
  setSearchQuery: (query: string) => void;
  setFilters: (filters: Partial<Filters>) => void;
  resetFilters: () => void;
  
  // Data actions
  addTransactions: (txs: Transaction[]) => void;
  clearAllData: () => void;
  
  // People management
  addPerson: (name: string, aliases: string[]) => string;
  addPeopleBatch: (newPeople: { name: string; aliases: string[] }[]) => { id: string; name: string; aliases: string[] }[];
  updatePerson: (id: string, name: string, aliases: string[]) => void;
  deletePerson: (id: string) => void;

  // Debt management
  addDebt: (personId: string, direction: 'OWE_ME' | 'I_OWE', description: string, originalAmount: number, creationDate: string) => void;
  updateDebt: (id: string, fields: Partial<Debt>) => void;
  deleteDebt: (id: string) => void;
  
  // Group management
  addGroup: (name: string, members: string[], totalAmount: number, shares: { [personId: string]: number }) => void;
  updateGroup: (id: string, fields: Partial<Group>) => void;
  deleteGroup: (id: string) => void;

  // Linking actions
  linkTransactionToPerson: (txId: string, personId: string | undefined, confidence?: number, matchReason?: string, isConfirmed?: boolean) => void;
  linkTransactionToDebt: (txId: string, debtId: string | undefined) => void;
  linkTransactionToGroup: (txId: string, groupId: string | undefined) => void;
  confirmTransactionMatch: (txId: string) => void;
  unlinkTransaction: (txId: string) => void;
}

const initialFilters: Filters = {
  peopleIds: [],
  minAmount: null,
  direction: 'ALL',
  status: 'ALL',
  dateRange: { start: null, end: null },
  includeMerchants: false,
};

export const useAppStore = create<AppStore>((set, get) => {
  // Helper to recalculate debt settled and outstanding amounts based on linked transactions
  const recalculateDebtsAndGroups = (
    transactions: Transaction[],
    debts: Debt[],
    groups: Group[]
  ) => {
    const updatedDebts = debts.map((debt) => {
      // Find all confirmed transactions linked to this debt
      const linkedTxs = transactions.filter(
        (tx) => tx.linkedDebtId === debt.id && tx.isConfirmed
      );

      // Settle logic:
      // If we owe Rahul (I_OWE), we settle by sending money (DEBIT)
      // If Rahul owes us (OWE_ME), Rahul settles by sending money (CREDIT)
      const oppositeType = debt.direction === 'OWE_ME' ? 'CREDIT' : 'DEBIT';
      const settledAmount = linkedTxs
        .filter((tx) => tx.type === oppositeType)
        .reduce((sum, tx) => sum + tx.amount, 0);

      const outstandingAmount = Math.max(0, debt.originalAmount - settledAmount);
      
      let status: 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED' = 'PENDING';
      if (settledAmount >= debt.originalAmount) {
        status = 'SETTLED';
      } else if (settledAmount > 0) {
        status = 'PARTIALLY_SETTLED';
      }

      return {
        ...debt,
        settledAmount,
        outstandingAmount,
        status,
        transactionIds: linkedTxs.map((tx) => tx.id),
      };
    });

    const updatedGroups = groups.map((group) => {
      const linkedTxs = transactions.filter(
        (tx) => tx.linkedGroupId === group.id && tx.isConfirmed
      );

      const settledAmount = linkedTxs.reduce((sum, tx) => sum + tx.amount, 0);
      const outstandingAmount = Math.max(0, group.totalAmount - settledAmount);

      let status: 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED' = 'PENDING';
      if (settledAmount >= group.totalAmount) {
        status = 'SETTLED';
      } else if (settledAmount > 0) {
        status = 'PARTIALLY_SETTLED';
      }

      return {
        ...group,
        settledAmount,
        outstandingAmount,
        status,
        transactionIds: linkedTxs.map((tx) => tx.id),
      };
    });

    return { updatedDebts, updatedGroups };
  };

  return {
    disclaimerAccepted: false,
    transactions: [],
    people: [],
    debts: [],
    groups: [],
    currentView: 'dashboard',
    searchQuery: '',
    filters: initialFilters,

    setDisclaimerAccepted: (accepted) => set({ disclaimerAccepted: accepted }),
    setCurrentView: (view) => set({ currentView: view }),
    setSearchQuery: (query) => set({ searchQuery: query }),
    setFilters: (newFilters) =>
      set((state) => ({ filters: { ...state.filters, ...newFilters } })),
    resetFilters: () => set({ filters: initialFilters }),

    addTransactions: (newTxs) =>
      set((state) => {
        const combined = [...state.transactions];
        // Prevent duplicates by checking referenceNumber or custom identifier (date + desc + amount)
        newTxs.forEach((tx) => {
          const exists = combined.some(
            (c) =>
              c.id === tx.id ||
              (c.date === tx.date &&
                c.description === tx.description &&
                c.amount === tx.amount &&
                c.type === tx.type &&
                c.sourceBank === tx.sourceBank)
          );
          if (!exists) {
            combined.push(tx);
          }
        });

        // Auto-create debt ledger entries for confirmed peer-to-peer transactions
        const finalDebts = [...state.debts];
        combined.forEach((tx) => {
          if (tx.linkedPersonId && tx.isConfirmed && !tx.merchantFlag && !tx.linkedDebtId && !tx.linkedGroupId) {
            const debtId = 'debt_' + Math.random().toString(36).substr(2, 9);
            const direction = tx.type === 'CREDIT' ? 'I_OWE' : 'OWE_ME';
            const newDebt = {
              id: debtId,
              personId: tx.linkedPersonId,
              direction,
              description: tx.description,
              originalAmount: tx.amount,
              settledAmount: 0,
              outstandingAmount: tx.amount,
              creationDate: tx.date,
              status: 'PENDING' as const,
              transactionIds: [tx.id],
            };
            finalDebts.push(newDebt);
            tx.linkedDebtId = debtId;
          }
        });

        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          combined,
          finalDebts,
          state.groups
        );
        return {
          transactions: combined,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),

    clearAllData: () =>
      set({
        transactions: [],
        people: [],
        debts: [],
        groups: [],
        filters: initialFilters,
        searchQuery: '',
        currentView: 'dashboard',
      }),

    addPerson: (name, aliases) => {
      const id = 'person_' + Math.random().toString(36).substr(2, 9);
      set((state) => ({
        people: [...state.people, { id, name, aliases }],
      }));
      return id;
    },

    addPeopleBatch: (newPeople) => {
      const created: { id: string; name: string; aliases: string[] }[] = [];
      set((state) => {
        const addedList = newPeople.map(p => {
          const id = 'person_' + Math.random().toString(36).substr(2, 9);
          const person = { id, name: p.name, aliases: p.aliases };
          created.push(person);
          return person;
        });
        return {
          people: [...state.people, ...addedList]
        };
      });
      return created;
    },

    updatePerson: (id, name, aliases) =>
      set((state) => {
        const updatedPeople = state.people.map((p) =>
          p.id === id ? { ...p, name, aliases } : p
        );
        return { people: updatedPeople };
      }),

    deletePerson: (id) =>
      set((state) => {
        // Unlink transactions linked to this person
        const updatedTxs = state.transactions.map((tx) =>
          tx.linkedPersonId === id
            ? {
                ...tx,
                linkedPersonId: undefined,
                confidence: undefined,
                matchReason: undefined,
                isConfirmed: false,
                linkedDebtId: undefined,
                linkedGroupId: undefined,
              }
            : tx
        );
        // Remove linked debts
        const updatedDebts = state.debts.filter((d) => d.personId !== id);
        // Remove from groups
        const updatedGroups = state.groups.map((g) => {
          const nextMembers = g.members.filter((mId) => mId !== id);
          const nextShares = { ...g.shares };
          delete nextShares[id];
          return {
            ...g,
            members: nextMembers,
            shares: nextShares,
          };
        });

        const { updatedDebts: reCalcDebts, updatedGroups: reCalcGroups } =
          recalculateDebtsAndGroups(updatedTxs, updatedDebts, updatedGroups);

        return {
          people: state.people.filter((p) => p.id !== id),
          transactions: updatedTxs,
          debts: reCalcDebts,
          groups: reCalcGroups,
        };
      }),

    addDebt: (personId, direction, description, originalAmount, creationDate) =>
      set((state) => {
        const id = 'debt_' + Math.random().toString(36).substr(2, 9);
        const newDebt: Debt = {
          id,
          personId,
          direction,
          description,
          originalAmount,
          settledAmount: 0,
          outstandingAmount: originalAmount,
          creationDate,
          status: 'PENDING',
          transactionIds: [],
        };
        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          state.transactions,
          [...state.debts, newDebt],
          state.groups
        );
        return { debts: updatedDebts, groups: updatedGroups };
      }),

    updateDebt: (id, fields) =>
      set((state) => {
        const updatedDebts = state.debts.map((d) =>
          d.id === id ? { ...d, ...fields } : d
        );
        const { updatedDebts: reCalcDebts, updatedGroups } =
          recalculateDebtsAndGroups(state.transactions, updatedDebts, state.groups);
        return { debts: reCalcDebts, groups: updatedGroups };
      }),

    deleteDebt: (id) =>
      set((state) => {
        // Unlink transactions linked to this debt
        const updatedTxs = state.transactions.map((tx) =>
          tx.linkedDebtId === id ? { ...tx, linkedDebtId: undefined } : tx
        );
        const filteredDebts = state.debts.filter((d) => d.id !== id);
        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          updatedTxs,
          filteredDebts,
          state.groups
        );
        return {
          transactions: updatedTxs,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),

    addGroup: (name, members, totalAmount, shares) =>
      set((state) => {
        const id = 'group_' + Math.random().toString(36).substr(2, 9);
        const newGroup: Group = {
          id,
          name,
          members,
          totalAmount,
          settledAmount: 0,
          outstandingAmount: totalAmount,
          shares,
          status: 'PENDING',
          transactionIds: [],
        };
        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          state.transactions,
          state.debts,
          [...state.groups, newGroup]
        );
        return { debts: updatedDebts, groups: updatedGroups };
      }),

    updateGroup: (id, fields) =>
      set((state) => {
        const updatedGroups = state.groups.map((g) =>
          g.id === id ? { ...g, ...fields } : g
        );
        const { updatedDebts, updatedGroups: reCalcGroups } =
          recalculateDebtsAndGroups(state.transactions, state.debts, updatedGroups);
        return { debts: updatedDebts, groups: reCalcGroups };
      }),

    deleteGroup: (id) =>
      set((state) => {
        const updatedTxs = state.transactions.map((tx) =>
          tx.linkedGroupId === id ? { ...tx, linkedGroupId: undefined } : tx
        );
        const filteredGroups = state.groups.filter((g) => g.id !== id);
        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          updatedTxs,
          state.debts,
          filteredGroups
        );
        return {
          transactions: updatedTxs,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),

    linkTransactionToPerson: (txId, personId, confidence, matchReason, isConfirmed = false) =>
      set((state) => {
        const updatedTxs = state.transactions.map((tx) =>
          tx.id === txId
            ? {
                ...tx,
                linkedPersonId: personId,
                confidence,
                matchReason,
                isConfirmed,
                // Clear active link if unlinking person
                linkedDebtId: personId ? tx.linkedDebtId : undefined,
                linkedGroupId: personId ? tx.linkedGroupId : undefined,
              }
            : tx
        );

        let finalDebts = [...state.debts];

        if (!personId) {
          // Unlinking person: Remove any auto-created debt linked ONLY to this transaction
          finalDebts = finalDebts.filter(d => !(d.transactionIds.length === 1 && d.transactionIds[0] === txId));
        } else {
          // Linking person: If confirmed and not a merchant, create auto-debt if it doesn't have one
          updatedTxs.forEach((tx) => {
            if (tx.id === txId && tx.isConfirmed && !tx.merchantFlag && !tx.linkedDebtId && !tx.linkedGroupId) {
              const debtId = 'debt_' + Math.random().toString(36).substr(2, 9);
              const direction = tx.type === 'CREDIT' ? 'I_OWE' : 'OWE_ME';
              const newDebt = {
                id: debtId,
                personId: personId,
                direction,
                description: tx.description,
                originalAmount: tx.amount,
                settledAmount: 0,
                outstandingAmount: tx.amount,
                creationDate: tx.date,
                status: 'PENDING' as const,
                transactionIds: [tx.id],
              };
              finalDebts.push(newDebt);
              tx.linkedDebtId = debtId;
            }
          });
        }

        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          updatedTxs,
          finalDebts,
          state.groups
        );
        return {
          transactions: updatedTxs,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),

    confirmTransactionMatch: (txId) =>
      set((state) => {
        const updatedTxs = state.transactions.map((tx) =>
          tx.id === txId ? { ...tx, isConfirmed: true } : tx
        );

        const finalDebts = [...state.debts];
        updatedTxs.forEach((tx) => {
          if (tx.id === txId && tx.linkedPersonId && !tx.merchantFlag && !tx.linkedDebtId && !tx.linkedGroupId) {
            const debtId = 'debt_' + Math.random().toString(36).substr(2, 9);
            const direction = tx.type === 'CREDIT' ? 'I_OWE' : 'OWE_ME';
            const newDebt = {
              id: debtId,
              personId: tx.linkedPersonId,
              direction,
              description: tx.description,
              originalAmount: tx.amount,
              settledAmount: 0,
              outstandingAmount: tx.amount,
              creationDate: tx.date,
              status: 'PENDING' as const,
              transactionIds: [tx.id],
            };
            finalDebts.push(newDebt);
            tx.linkedDebtId = debtId;
          }
        });

        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          updatedTxs,
          finalDebts,
          state.groups
        );
        return {
          transactions: updatedTxs,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),

    linkTransactionToDebt: (txId, debtId) =>
      set((state) => {
        const updatedTxs = state.transactions.map((tx) =>
          tx.id === txId ? { ...tx, linkedDebtId: debtId, isConfirmed: debtId ? true : tx.isConfirmed } : tx
        );
        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          updatedTxs,
          state.debts,
          state.groups
        );
        return {
          transactions: updatedTxs,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),

    linkTransactionToGroup: (txId, groupId) =>
      set((state) => {
        const updatedTxs = state.transactions.map((tx) =>
          tx.id === txId ? { ...tx, linkedGroupId: groupId, isConfirmed: groupId ? true : tx.isConfirmed } : tx
        );
        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          updatedTxs,
          state.debts,
          state.groups
        );
        return {
          transactions: updatedTxs,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),

    unlinkTransaction: (txId) =>
      set((state) => {
        const updatedTxs = state.transactions.map((tx) =>
          tx.id === txId
            ? {
                ...tx,
                linkedPersonId: undefined,
                linkedDebtId: undefined,
                linkedGroupId: undefined,
                confidence: undefined,
                matchReason: undefined,
                isConfirmed: false,
              }
            : tx
        );

        // Remove any auto-created debt linked ONLY to this transaction
        const finalDebts = state.debts.filter(d => !(d.transactionIds.length === 1 && d.transactionIds[0] === txId));

        const { updatedDebts, updatedGroups } = recalculateDebtsAndGroups(
          updatedTxs,
          finalDebts,
          state.groups
        );
        return {
          transactions: updatedTxs,
          debts: updatedDebts,
          groups: updatedGroups,
        };
      }),
  };
});
