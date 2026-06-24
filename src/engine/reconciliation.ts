import type { Transaction, Person } from '../types';

// A dictionary of common merchants to automatically categorize and exclude from debt calculations
const MERCHANTS = [
  'amazon', 'flipkart', 'swiggy', 'zomato', 'jio', 'airtel', 'netflix', 'spotify', 
  'google', 'apple', 'uber', 'ola', 'zepto', 'blinkit', 'myntra', 'tata cliq', 
  'starbucks', 'mcdonald', 'kfc', 'domino', 'pizza hut', 'paytm', 'phonepe', 
  'bookmyshow', 'irctc', 'makemytrip', 'indigo', 'cred', 'razorpay', 'billdesk', 
  'steam', 'playstation', 'microsoft', 'adobe', 'canva', 'zoom', 'aws', 'github', 
  'nykaa', 'urban company', 'decathlon', 'ikea', 'netflix', 'youtube'
];

/**
 * Checks if a transaction description matches a merchant
 */
export function detectMerchant(description: string): { isMerchant: boolean; category: string; merchantName?: string } {
  const descLower = description.toLowerCase();
  
  for (const merchant of MERCHANTS) {
    if (descLower.includes(merchant)) {
      // Capitalize first letter of merchant name
      const merchantName = merchant.charAt(0).toUpperCase() + merchant.slice(1);
      
      // Determine category
      let category = 'Merchant';
      if (['swiggy', 'zomato', 'starbucks', 'mcdonald', 'kfc', 'domino', 'pizza hut'].includes(merchant)) {
        category = 'Food & Dining';
      } else if (['jio', 'airtel'].includes(merchant)) {
        category = 'Utilities & Bills';
      } else if (['netflix', 'spotify', 'youtube', 'steam', 'playstation', 'bookmyshow'].includes(merchant)) {
        category = 'Entertainment';
      } else if (['uber', 'ola', 'irctc', 'makemytrip', 'indigo'].includes(merchant)) {
        category = 'Travel & Transport';
      } else if (['amazon', 'flipkart', 'myntra', 'nykaa', 'decathlon', 'ikea', 'tata cliq'].includes(merchant)) {
        category = 'Shopping';
      } else if (['google', 'apple', 'microsoft', 'adobe', 'canva', 'zoom', 'aws', 'github'].includes(merchant)) {
        category = 'Software & Subscriptions';
      }
      
      return { isMerchant: true, category, merchantName };
    }
  }
  
  return { isMerchant: false, category: 'Transfer' };
}

/**
 * Matches a transaction description against a contact list and returns match details
 */
export function reconcileTransaction(
  description: string,
  people: Person[]
): { linkedPersonId?: string; confidence: number; matchReason?: string } {
  const descLower = description.toLowerCase();
  
  let bestMatch: { personId: string; confidence: number; reason: string } | null = null;

  for (const person of people) {
    // Check person name
    const nameLower = person.name.toLowerCase();
    
    // Check each alias
    for (const alias of person.aliases) {
      const aliasLower = alias.toLowerCase().trim();
      if (!aliasLower) continue;

      // 1. UPI ID VPA match (e.g. rahul@ybl)
      if (aliasLower.includes('@')) {
        // If alias is a VPA, check if the exact VPA exists in transaction description
        if (descLower.includes(aliasLower)) {
          const match = {
            personId: person.id,
            confidence: 100,
            reason: `Exact UPI ID match (${alias})`
          };
          if (!bestMatch || match.confidence > bestMatch.confidence) {
            bestMatch = match;
          }
        }
      }
      
      // 2. Phone Number match (usually 10 digits)
      else if (/^\+?\d{10,12}$/.test(aliasLower.replace(/\s+/g, ''))) {
        const phoneDigits = aliasLower.replace(/\D/g, '');
        if (phoneDigits.length >= 10 && descLower.replace(/\D/g, '').includes(phoneDigits)) {
          const match = {
            personId: person.id,
            confidence: 100,
            reason: `Exact Phone Number match (${alias})`
          };
          if (!bestMatch || match.confidence > bestMatch.confidence) {
            bestMatch = match;
          }
        }
      }
      
      // 3. Name Match
      else {
        // Direct string match of alias in description
        if (descLower.includes(aliasLower)) {
          // If alias is the full name, high confidence (90%)
          // If it is a shorter variant, medium-high confidence (80%)
          const isFullName = aliasLower === nameLower;
          const confidence = isFullName ? 90 : 85;
          const match = {
            personId: person.id,
            confidence,
            reason: `Alias matched: "${alias}"`
          };
          if (!bestMatch || match.confidence > bestMatch.confidence) {
            bestMatch = match;
          }
        }
      }
    }

    // Direct check of the main name
    if (descLower.includes(nameLower)) {
      const match = {
        personId: person.id,
        confidence: 90,
        reason: `Contact name matched: "${person.name}"`
      };
      if (!bestMatch || match.confidence > bestMatch.confidence) {
        bestMatch = match;
      }
    }

    // Try split name matches (e.g. Rahul and Kumar)
    const nameParts = nameLower.split(/\s+/).filter(part => part.length > 2);
    if (nameParts.length > 1) {
      const allPartsMatched = nameParts.every(part => descLower.includes(part));
      if (allPartsMatched) {
        const match = {
          personId: person.id,
          confidence: 80,
          reason: `All parts of contact name matched`
        };
        if (!bestMatch || match.confidence > bestMatch.confidence) {
          bestMatch = match;
        }
      }
    }
  }

  if (bestMatch) {
    return {
      linkedPersonId: bestMatch.personId,
      confidence: bestMatch.confidence,
      matchReason: bestMatch.reason
    };
  }

  return { confidence: 0 };
}

/**
 * Extracts a person's name and optional UPI ID (alias) from transaction description.
 */
export function extractNameFromDescription(description: string): { name: string; alias?: string } | null {
  // If it is a known merchant, don't extract as a person name
  const merchantDetect = detectMerchant(description);
  if (merchantDetect.isMerchant) {
    return null;
  }

  // Detect UPI ID (VPA) if any
  const vpaMatch = description.match(/([a-zA-Z0-9.\-_]+)@([a-zA-Z0-9]+)/);
  const upiId = vpaMatch ? vpaMatch[0] : undefined;

  // Split description into segments by common delimiters '/' and '-'
  const segments = description.split(/[\/\-]/).map(s => s.trim());
  
  // Find index of reference number (12 digits)
  const refIdx = segments.findIndex(s => /^\b\d{12}\b$/.test(s));
  
  // Find index of UPI ID (contains '@')
  const upiIdx = segments.findIndex(s => s.includes('@'));

  const isValidPersonName = (str: string): boolean => {
    const cleaned = str.replace(/[^a-zA-Z\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = cleaned.split(' ');
    if (words.length < 1 || words.length > 4) return false;
    
    const hasLongWord = words.some(w => w.length > 2);
    if (!hasLongWord) return false;
    
    return words.every(w => {
      const lower = w.toLowerCase();
      // Short words (initials) must be purely alphabetical
      if (w.length <= 2) {
        return /^[a-zA-Z]+$/.test(w);
      }
      return !['transfer', 'payment', 'refund', 'charge', 'interest', 'tax', 'bill', 'mobile', 'recharge', 'salary', 'cash', 'self', 'bank', 'saving', 'credit', 'debit', 'value', 'date', 'ref', 'chq', 'no', 'paid', 'via', 'dr', 'cr', 'upi', 'imps', 'neft', 'yesb'].includes(lower);
    });
  };

  const formatName = (str: string): string => {
    return str.replace(/[^a-zA-Z\s]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
  };

  // 1. Try structural matching: segment after the 12-digit reference number
  if (refIdx !== -1 && refIdx + 1 < segments.length) {
    const candidate = segments[refIdx + 1];
    if (isValidPersonName(candidate)) {
      return { name: formatName(candidate), alias: upiId };
    }
  }

  // 2. Try structural matching: segment before the UPI ID
  if (upiIdx !== -1 && upiIdx - 1 >= 0) {
    const candidate = segments[upiIdx - 1];
    if (isValidPersonName(candidate)) {
      return { name: formatName(candidate), alias: upiId };
    }
  }

  // Fallback 1: split by common separators like '/', '-', '\', ':', ' TO ', ' BY '
  const parts = description.split(/[\/\-\\:]/);
  for (const part of parts) {
    const candidate = part.trim();
    if (isValidPersonName(candidate)) {
      return { name: formatName(candidate), alias: upiId };
    }
  }

  // Fallback 2: split by space and search for name-like sequences
  const cleanDesc = description.replace(/BY TRANSFER|TO TRANSFER|TRANSFER FROM|TRANSFER TO|TRANSFER|UPI|IMPS|NEFT|PAYTM|PHONEPE|GPay|GOOGLE PAY/gi, ' ').trim();
  const spaceParts = cleanDesc.split(/\s+/);
  for (let i = 0; i < spaceParts.length - 1; i++) {
    const word1 = spaceParts[i].replace(/[^a-zA-Z]/g, '');
    const word2 = spaceParts[i+1].replace(/[^a-zA-Z]/g, '');
    
    const checkWord = (w: string) => {
      const lower = w.toLowerCase();
      return w.length > 2 && !['transfer', 'payment', 'refund', 'charge', 'interest', 'tax', 'bill', 'mobile', 'recharge', 'salary', 'cash', 'self', 'bank', 'saving', 'credit', 'debit'].includes(lower);
    };

    if (checkWord(word1) && checkWord(word2)) {
      const name = word1.charAt(0).toUpperCase() + word1.slice(1).toLowerCase() + ' ' + word2.charAt(0).toUpperCase() + word2.slice(1).toLowerCase();
      return { name, alias: upiId };
    }
  }

  return null;
}
