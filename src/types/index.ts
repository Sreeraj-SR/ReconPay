export interface Transaction {
  id: string;
  date: string; // ISO date YYYY-MM-DD
  description: string;
  amount: number;
  type: 'DEBIT' | 'CREDIT';
  category: string;
  referenceNumber?: string;
  merchantFlag: boolean;
  sourceBank: string;
  linkedPersonId?: string;
  linkedDebtId?: string;
  linkedGroupId?: string;
  confidence?: number;
  matchReason?: string;
  isConfirmed?: boolean; // User confirmed link
}

export interface Person {
  id: string;
  name: string;
  aliases: string[]; // UPI IDs, phone numbers, name variants, etc.
}

export interface Debt {
  id: string;
  personId: string;
  direction: 'OWE_ME' | 'I_OWE';
  description: string;
  originalAmount: number;
  settledAmount: number;
  outstandingAmount: number;
  creationDate: string; // ISO date YYYY-MM-DD
  status: 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED';
  transactionIds: string[]; // Associated transaction IDs
}

export interface Group {
  id: string;
  name: string;
  members: string[]; // Person IDs
  totalAmount: number;
  settledAmount: number;
  outstandingAmount: number;
  shares: { [personId: string]: number }; // Share amount per member
  status: 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED';
  transactionIds: string[]; // Associated transaction IDs
}
