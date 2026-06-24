import type { Person } from '../types';

interface FilterState {
  peopleIds: string[];
  minAmount: number | null;
  direction: 'ALL' | 'OWE_ME' | 'I_OWE';
  status: 'ALL' | 'SETTLED' | 'PARTIALLY_SETTLED' | 'PENDING';
  includeMerchants: boolean;
}

/**
 * Translates a user's natural language search query into UI filter overrides
 * 
 * @param query The user's search text
 * @param people The list of people in memory
 * @returns Partial filter properties, or null if no NLP rules matched
 */
export function parseNLPQuery(query: string, people: Person[]): Partial<FilterState> | null {
  const q = query.toLowerCase().trim();
  if (!q) return null;

  const filters: Partial<FilterState> = {};
  let matched = false;

  // 1. Match names of people
  const matchedPeopleIds: string[] = [];
  for (const person of people) {
    const nameLower = person.name.toLowerCase();
    const firstName = nameLower.split(/\s+/)[0];
    
    // Check if full name or first name is mentioned in the query
    if (q.includes(nameLower) || (firstName && firstName.length > 2 && q.includes(firstName))) {
      matchedPeopleIds.push(person.id);
    }
  }
  if (matchedPeopleIds.length > 0) {
    filters.peopleIds = matchedPeopleIds;
    matched = true;
  }

  // 2. Match amount filters (e.g. above 5000, > 1000)
  const amountMatch = q.match(/(?:above|over|greater than|more than|>|above\s*₹|>\s*₹)\s*(\d+)/i);
  if (amountMatch) {
    filters.minAmount = parseInt(amountMatch[1], 10);
    matched = true;
  }

  // 3. Match status (pending, settled, partially settled)
  if (q.includes('pending') || q.includes('outstanding') || q.includes('unsettled')) {
    filters.status = 'PENDING';
    matched = true;
  } else if (q.includes('partially settled') || q.includes('partial')) {
    filters.status = 'PARTIALLY_SETTLED';
    matched = true;
  } else if (q.includes('settled') || q.includes('completed')) {
    filters.status = 'SETTLED';
    matched = true;
  }

  // 4. Match direction / payment types
  // "repayments from Rahul" -> CREDIT transactions from Rahul
  // "payments to Akhil" -> DEBIT transactions to Akhil
  if (q.includes('repayment') || q.includes('received') || q.includes('credit')) {
    filters.direction = 'OWE_ME'; // People owing me (we receive credits)
    matched = true;
  } else if (q.includes('payment to') || q.includes('sent') || q.includes('debit') || q.includes('paid to')) {
    filters.direction = 'I_OWE'; // People I owe (we pay debits)
    matched = true;
  } else if (q.includes('people owing me') || q.includes('who owes me')) {
    filters.direction = 'OWE_ME';
    matched = true;
  } else if (q.includes('i owe') || q.includes('who i owe')) {
    filters.direction = 'I_OWE';
    matched = true;
  }

  // 5. Merchant exclusions
  if (q.includes('exclude merchant') || q.includes('only personal') || q.includes('personal transactions') || q.includes('no merchants')) {
    filters.includeMerchants = false;
    matched = true;
  } else if (q.includes('include merchant') || q.includes('show merchant')) {
    filters.includeMerchants = true;
    matched = true;
  }

  return matched ? filters : null;
}
