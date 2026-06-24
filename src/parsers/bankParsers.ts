import type { Transaction } from '../types';

export interface BankParser {
  parse(lines: string[][]): Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[];
}

// Support various date formats:
// - dd/MM/yyyy, dd-MM-yyyy, dd/MM/yy, dd-MMM-yyyy, d MMM yyyy, yyyy-MM-dd, yyyy/MM/dd
// - Optionally allows space and time (e.g. "24/06/2026 12:30", "2026-06-24 15:45:00", "24-Jun-2026 11:15 AM")
const datePattern = /(\d{1,2}[-/\s]([A-Za-z]{3}|\d{1,2})[-/\s]\d{2,4}|\d{4}[-/\s]\d{1,2}[-/\s]\d{1,2})/;

function cleanAmount(str: string): number | null {
  const cleaned = str.replace(/[₹\s,]|Rs\.?|Dr|Cr/gi, '').trim();
  if (cleaned === '' || isNaN(Number(cleaned))) return null;
  return parseFloat(cleaned);
}

function findDateIdx(line: string[]): number {
  for (let j = 0; j < Math.min(line.length, 3); j++) {
    if (line[j] && datePattern.test(line[j].trim())) {
      return j;
    }
  }
  return -1;
}

function isHeaderRow(rowText: string): boolean {
  const hasDate = rowText.includes('date') || rowText.includes('txn') || rowText.includes('value') || rowText.includes('tran');
  const hasDesc = rowText.includes('description') || rowText.includes('narration') || rowText.includes('particulars') || rowText.includes('remarks');
  const hasMoney = rowText.includes('debit') || rowText.includes('credit') || rowText.includes('withdrawal') || rowText.includes('deposit') || rowText.includes('amount') || rowText.includes('balance');
  return hasDate && hasDesc && hasMoney;
}

function parseDateString(dateStr: string): string {
  const match = dateStr.match(datePattern);
  if (!match) return dateStr;
  
  const target = match[0].trim();
  const cleaned = target.replace(/\s+/g, ' ');

  const months: { [key: string]: string } = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    january: '01', february: '02', march: '03', april: '04', june: '06',
    july: '07', august: '08', september: '09', october: '10', november: '11', december: '12'
  };

  // YYYY-MM-DD or YYYY/MM/DD
  const matchY = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (matchY) {
    const year = matchY[1];
    const month = matchY[2].padStart(2, '0');
    const day = matchY[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // 24 Jun 2026 / 24-Jun-26 / 24/Jun/2026
  const matchM = cleaned.match(/^(\d{1,2})[-/\s]([A-Za-z]+)[-/\s](\d{2,4})$/);
  if (matchM) {
    const day = matchM[1].padStart(2, '0');
    const monthName = matchM[2].toLowerCase();
    const month = months[monthName] || '01';
    let year = matchM[3];
    if (year.length === 2) year = '20' + year;
    return `${year}-${month}-${day}`;
  }

  // 24/06/2026 / 24-06-2026 / 24/06/26
  const matchN = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (matchN) {
    const day = matchN[1].padStart(2, '0');
    const month = matchN[2].padStart(2, '0');
    let year = matchN[3];
    if (year.length === 2) year = '20' + year;
    return `${year}-${month}-${day}`;
  }

  return dateStr;
}

// Extract reference numbers (UPI transaction ID is usually 12 digits, reference numbers can be alphanumeric)
function extractRefNumber(description: string): string | undefined {
  // UPI transaction IDs are 12 digits.
  const upiMatch = description.match(/\b\d{12}\b/);
  if (upiMatch) return upiMatch[0];
  
  // Try IMPS/NEFT reference format
  const refMatch = description.match(/\b[A-Z]{4}\d{7,11}\b/i);
  if (refMatch) return refMatch[0];

  return undefined;
}

/**
 * SBI PARSER
 */
export class SBIParser implements BankParser {
  parse(lines: string[][]): Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] {
    const txs: Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] = [];
    let isHeaderPassed = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length === 0) continue;

      // Detect header row
      if (!isHeaderPassed) {
        const rowText = line.join(' ').toLowerCase();
        if (
          isHeaderRow(rowText) || 
          (rowText.includes('txn date') && rowText.includes('description') && (rowText.includes('debit') || rowText.includes('credit')))
        ) {
          isHeaderPassed = true;
          continue;
        }
        
        // Fallback check
        const hasDateIdx = findDateIdx(line);
        if (hasDateIdx !== -1) {
          const numbersCount = line.filter((cell, idx) => idx > hasDateIdx && cleanAmount(cell) !== null).length;
          if (numbersCount >= 1) {
            isHeaderPassed = true;
          } else {
            continue;
          }
        } else {
          continue;
        }
      }

      // Check if start of transaction
      const dateIdx = findDateIdx(line);
      if (dateIdx !== -1) {
        const dateCell = line[dateIdx];
        let date = parseDateString(dateCell);
        let description = '';
        let refNo: string | undefined;
        let amount = 0;
        let type: 'DEBIT' | 'CREDIT' = 'DEBIT';

        // Find numbers
        const numbers: { val: number; str: string; index: number }[] = [];
        line.forEach((cell, idx) => {
          if (idx > dateIdx) { // Skip date index
            const amt = cleanAmount(cell);
            if (amt !== null) {
              numbers.push({ val: amt, str: cell, index: idx });
            }
          }
        });

        // Description is usually cells between date and first number/ref column
        const descParts: string[] = [];
        for (let j = dateIdx + 1; j < line.length; j++) {
          const cell = line[j];
          if (numbers.some(n => n.index === j)) break;
          descParts.push(cell);
        }
        description = descParts.join(' ').trim();

        // Determine amounts from the numbers
        if (numbers.length >= 2) {
          const amountObj = numbers[numbers.length - 2];
          amount = amountObj.val;

          // Debit / Credit column detection
          // In standard SBI: [Txn Date, Value Date, Description, Ref/Chq No, Debit, Credit, Balance]
          const amtIdx = amountObj.index;
          if (amtIdx === dateIdx + 4) {
            type = 'DEBIT';
          } else if (amtIdx === dateIdx + 5) {
            type = 'CREDIT';
          } else {
            // Fallback: search keywords in description
            const descLower = description.toLowerCase();
            if (descLower.includes('transfer to') || descLower.includes('to ') || descLower.includes('dr')) {
              type = 'DEBIT';
            } else if (descLower.includes('transfer from') || descLower.includes('by ') || descLower.includes('cr') || descLower.includes('refund') || descLower.includes('interest')) {
              type = 'CREDIT';
            }
          }
        } else if (numbers.length === 1) {
          // If only 1 number is found, it might be the transaction amount (without balance)
          amount = numbers[0].val;
          const descLower = description.toLowerCase();
          if (descLower.includes('transfer from') || descLower.includes('by ') || descLower.includes('cr') || descLower.includes('refund') || descLower.includes('interest')) {
            type = 'CREDIT';
          }
        }

        refNo = extractRefNumber(description);

        txs.push({
          date,
          description,
          amount,
          type,
          category: 'Transfer',
          referenceNumber: refNo,
          merchantFlag: false,
          sourceBank: 'SBI',
        });
      } else if (txs.length > 0 && line.length > 0) {
        // Multi-line description continuation
        const lastTx = txs[txs.length - 1];
        const rowText = line.join(' ').trim();
        if (
          !rowText.toLowerCase().includes('page') &&
          !rowText.toLowerCase().includes('total') &&
          !rowText.toLowerCase().includes('carried') &&
          !rowText.toLowerCase().includes('brought') &&
          rowText.length < 150
        ) {
          lastTx.description += ' ' + rowText;
          const ref = extractRefNumber(lastTx.description);
          if (ref) lastTx.referenceNumber = ref;
        }
      }
    }
    return txs;
  }
}

/**
 * HDFC PARSER
 */
export class HDFCParser implements BankParser {
  parse(lines: string[][]): Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] {
    const txs: Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] = [];
    let isHeaderPassed = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length === 0) continue;

      if (!isHeaderPassed) {
        const rowText = line.join(' ').toLowerCase();
        if (
          isHeaderRow(rowText) || 
          (rowText.includes('narration') && (rowText.includes('withdrawal') || rowText.includes('deposit')))
        ) {
          isHeaderPassed = true;
          continue;
        }
        
        // Fallback
        const hasDateIdx = findDateIdx(line);
        if (hasDateIdx !== -1) {
          const numbersCount = line.filter((cell, idx) => idx > hasDateIdx && cleanAmount(cell) !== null).length;
          if (numbersCount >= 1) {
            isHeaderPassed = true;
          } else {
            continue;
          }
        } else {
          continue;
        }
      }

      const dateIdx = findDateIdx(line);
      if (dateIdx !== -1) {
        const date = parseDateString(line[dateIdx]);
        let description = '';
        let refNo: string | undefined;
        let amount = 0;
        let type: 'DEBIT' | 'CREDIT' = 'DEBIT';

        // Find amounts
        const numbers: { val: number; index: number }[] = [];
        line.forEach((cell, idx) => {
          if (idx > dateIdx) {
            const amt = cleanAmount(cell);
            if (amt !== null) {
              numbers.push({ val: amt, index: idx });
            }
          }
        });

        // Description collection
        const descParts: string[] = [];
        for (let j = dateIdx + 1; j < line.length; j++) {
          if (numbers.some(n => n.index === j)) break;
          descParts.push(line[j]);
        }
        description = descParts.join(' ').trim();

        if (numbers.length >= 2) {
          const amountObj = numbers[numbers.length - 2];
          amount = amountObj.val;

          // HDFC columns: Date(dateIdx), Narration(dateIdx+1), Chq/Ref(dateIdx+2), Value Date(dateIdx+3), Withdrawal(dateIdx+4), Deposit(dateIdx+5), Balance(dateIdx+6)
          const amtIdx = amountObj.index;
          if (amtIdx === dateIdx + 4) {
            type = 'DEBIT';
          } else if (amtIdx === dateIdx + 5) {
            type = 'CREDIT';
          } else {
            const descLower = description.toLowerCase();
            if (descLower.includes('upi-') && (descLower.includes('sent') || descLower.includes('dr'))) {
              type = 'DEBIT';
            } else if (descLower.includes('upi-') && (descLower.includes('received') || descLower.includes('cr'))) {
              type = 'CREDIT';
            }
          }
        } else if (numbers.length === 1) {
          amount = numbers[0].val;
          const descLower = description.toLowerCase();
          if (descLower.includes('upi-') && (descLower.includes('received') || descLower.includes('cr'))) {
            type = 'CREDIT';
          }
        }

        refNo = extractRefNumber(description);

        txs.push({
          date,
          description,
          amount,
          type,
          category: 'Transfer',
          referenceNumber: refNo,
          merchantFlag: false,
          sourceBank: 'HDFC',
        });
      } else if (txs.length > 0 && line.length > 0) {
        const lastTx = txs[txs.length - 1];
        const rowText = line.join(' ').trim();
        if (
          !rowText.toLowerCase().includes('statement') &&
          !rowText.toLowerCase().includes('total') &&
          !rowText.toLowerCase().includes('page') &&
          rowText.length < 150
        ) {
          lastTx.description += ' ' + rowText;
          const ref = extractRefNumber(lastTx.description);
          if (ref) lastTx.referenceNumber = ref;
        }
      }
    }
    return txs;
  }
}

/**
 * ICICI PARSER
 */
export class ICICIParser implements BankParser {
  parse(lines: string[][]): Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] {
    const txs: Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] = [];
    let isHeaderPassed = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length === 0) continue;

      if (!isHeaderPassed) {
        const rowText = line.join(' ').toLowerCase();
        if (
          isHeaderRow(rowText) || 
          (rowText.includes('transaction remarks') || (rowText.includes('txn date') && rowText.includes('remarks')))
        ) {
          isHeaderPassed = true;
          continue;
        }
        
        // Fallback
        const hasDateIdx = findDateIdx(line);
        if (hasDateIdx !== -1) {
          const numbersCount = line.filter((cell, idx) => idx > hasDateIdx && cleanAmount(cell) !== null).length;
          if (numbersCount >= 1) {
            isHeaderPassed = true;
          } else {
            continue;
          }
        } else {
          continue;
        }
      }

      const dateIdx = findDateIdx(line);
      if (dateIdx !== -1) {
        const date = parseDateString(line[dateIdx]);
        let description = '';
        let refNo: string | undefined;
        let amount = 0;
        let type: 'DEBIT' | 'CREDIT' = 'DEBIT';

        // ICICI cols: Txn Date, Value Date, Cheque No, Transaction Remarks, Amount (Dr/Cr or separate columns), Balance
        const numbers: { val: number; index: number }[] = [];
        line.forEach((cell, idx) => {
          if (idx > dateIdx) {
            const amt = cleanAmount(cell);
            if (amt !== null) {
              numbers.push({ val: amt, index: idx });
            }
          }
        });

        // Description collection
        const descParts: string[] = [];
        for (let j = dateIdx + 2; j < line.length; j++) { // Skip value date
          if (numbers.some(n => n.index === j)) break;
          if (line[j] === 'Dr' || line[j] === 'Cr') break;
          descParts.push(line[j]);
        }
        description = descParts.join(' ').trim();

        // Check if there is an explicit 'Dr' or 'Cr' column
        const typeCell = line.find(cell => cell === 'Dr' || cell === 'Cr');
        if (typeCell) {
          type = typeCell === 'Dr' ? 'DEBIT' : 'CREDIT';
        }

        if (numbers.length >= 2) {
          amount = numbers[numbers.length - 2].val;
          if (!typeCell) {
            const descLower = description.toLowerCase();
            if (descLower.includes('cr') || descLower.includes('received') || descLower.includes('interest')) {
              type = 'CREDIT';
            } else {
              type = 'DEBIT';
            }
          }
        } else if (numbers.length === 1) {
          amount = numbers[0].val;
          if (!typeCell) {
            const descLower = description.toLowerCase();
            if (descLower.includes('cr') || descLower.includes('received') || descLower.includes('interest')) {
              type = 'CREDIT';
            }
          }
        }

        refNo = extractRefNumber(description);

        txs.push({
          date,
          description,
          amount,
          type,
          category: 'Transfer',
          referenceNumber: refNo,
          merchantFlag: false,
          sourceBank: 'ICICI',
        });
      } else if (txs.length > 0 && line.length > 0) {
        const lastTx = txs[txs.length - 1];
        const rowText = line.join(' ').trim();
        if (
          !rowText.toLowerCase().includes('statement') &&
          !rowText.toLowerCase().includes('total') &&
          rowText.length < 150
        ) {
          lastTx.description += ' ' + rowText;
          const ref = extractRefNumber(lastTx.description);
          if (ref) lastTx.referenceNumber = ref;
        }
      }
    }
    return txs;
  }
}

/**
 * FEDERAL BANK PARSER
 */
export class FederalParser implements BankParser {
  parse(lines: string[][]): Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] {
    const txs: Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] = [];
    let isHeaderPassed = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length === 0) continue;

      if (!isHeaderPassed) {
        const rowText = line.join(' ').toLowerCase();
        if (
          isHeaderRow(rowText) || 
          (rowText.includes('tran date') && rowText.includes('debit') && rowText.includes('credit'))
        ) {
          isHeaderPassed = true;
          continue;
        }
        
        // Fallback
        const hasDateIdx = findDateIdx(line);
        if (hasDateIdx !== -1) {
          const numbersCount = line.filter((cell, idx) => idx > hasDateIdx && cleanAmount(cell) !== null).length;
          if (numbersCount >= 1) {
            isHeaderPassed = true;
          } else {
            continue;
          }
        } else {
          continue;
        }
      }

      const dateIdx = findDateIdx(line);
      if (dateIdx !== -1) {
        const date = parseDateString(line[dateIdx]);
        let description = '';
        let refNo: string | undefined;
        let amount = 0;
        let type: 'DEBIT' | 'CREDIT' = 'DEBIT';

        // Federal: Date, Description, Chq/Ref, Debit, Credit, Balance
        const numbers: { val: number; index: number }[] = [];
        line.forEach((cell, idx) => {
          if (idx > dateIdx) {
            const amt = cleanAmount(cell);
            if (amt !== null) {
              numbers.push({ val: amt, index: idx });
            }
          }
        });

        const descParts: string[] = [];
        for (let j = dateIdx + 1; j < line.length; j++) {
          if (numbers.some(n => n.index === j)) break;
          descParts.push(line[j]);
        }
        description = descParts.join(' ').trim();

        if (numbers.length >= 2) {
          const amountObj = numbers[numbers.length - 2];
          amount = amountObj.val;
          
          const amtIdx = amountObj.index;
          // Index positions in 6 column table: Date(dateIdx), Description(dateIdx+1), ChqRef(dateIdx+2), Debit(dateIdx+3), Credit(dateIdx+4), Balance(dateIdx+5)
          if (amtIdx === dateIdx + 3) {
            type = 'DEBIT';
          } else if (amtIdx === dateIdx + 4) {
            type = 'CREDIT';
          } else {
            if (description.toLowerCase().includes('credited') || description.toLowerCase().includes('received')) {
              type = 'CREDIT';
            }
          }
        } else if (numbers.length === 1) {
          amount = numbers[0].val;
          if (description.toLowerCase().includes('credited') || description.toLowerCase().includes('received')) {
            type = 'CREDIT';
          }
        }

        refNo = extractRefNumber(description);

        txs.push({
          date,
          description,
          amount,
          type,
          category: 'Transfer',
          referenceNumber: refNo,
          merchantFlag: false,
          sourceBank: 'Federal',
        });
      } else if (txs.length > 0 && line.length > 0) {
        const lastTx = txs[txs.length - 1];
        const rowText = line.join(' ').trim();
        if (
          !rowText.toLowerCase().includes('page') &&
          !rowText.toLowerCase().includes('total') &&
          rowText.length < 150
        ) {
          lastTx.description += ' ' + rowText;
          const ref = extractRefNumber(lastTx.description);
          if (ref) lastTx.referenceNumber = ref;
        }
      }
    }
    return txs;
  }
}

/**
 * CANARA BANK PARSER
 */
export class CanaraParser implements BankParser {
  parse(lines: string[][]): Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] {
    const txs: Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] = [];
    let isHeaderPassed = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length === 0) continue;

      if (!isHeaderPassed) {
        const rowText = line.join(' ').toLowerCase();
        if (
          isHeaderRow(rowText) || 
          (rowText.includes('description') && (rowText.includes('withdrawal') || rowText.includes('deposit')))
        ) {
          isHeaderPassed = true;
          continue;
        }
        
        // Fallback
        const hasDateIdx = findDateIdx(line);
        if (hasDateIdx !== -1) {
          const numbersCount = line.filter((cell, idx) => idx > hasDateIdx && cleanAmount(cell) !== null).length;
          if (numbersCount >= 1) {
            isHeaderPassed = true;
          } else {
            continue;
          }
        } else {
          continue;
        }
      }

      const dateIdx = findDateIdx(line);
      if (dateIdx !== -1) {
        const date = parseDateString(line[dateIdx]);
        let description = '';
        let refNo: string | undefined;
        let amount = 0;
        let type: 'DEBIT' | 'CREDIT' = 'DEBIT';

        // Canara: Date, Particulars, Deposits (Cr), Withdrawals (Dr), Balance
        const numbers: { val: number; index: number }[] = [];
        line.forEach((cell, idx) => {
          if (idx > dateIdx) {
            const amt = cleanAmount(cell);
            if (amt !== null) {
              numbers.push({ val: amt, index: idx });
            }
          }
        });

        description = (line[dateIdx + 1] || '').trim();

        const deposit = cleanAmount(line[dateIdx + 2] || '');
        const withdrawal = cleanAmount(line[dateIdx + 3] || '');
        let foundAmount = false;

        if (deposit !== null && deposit > 0) {
          amount = deposit;
          type = 'CREDIT';
          foundAmount = true;
        } else if (withdrawal !== null && withdrawal > 0) {
          amount = withdrawal;
          type = 'DEBIT';
          foundAmount = true;
        } else if (numbers.length > 0) {
          const balanceIndex = dateIdx + 4;
          const nonBalanceNumbers = numbers.filter(n => n.index !== balanceIndex);
          const amountObj = nonBalanceNumbers[nonBalanceNumbers.length - 1] || numbers[0];
          amount = amountObj.val;
          foundAmount = true;

          if (amountObj.index === dateIdx + 2) {
            type = 'CREDIT';
          } else if (amountObj.index === dateIdx + 3) {
            type = 'DEBIT';
          } else if (description.toLowerCase().includes('cr') || description.toLowerCase().includes('by')) {
            type = 'CREDIT';
          }
        }

        refNo = extractRefNumber(description);

        if (!foundAmount) {
          continue;
        }

        txs.push({
          date,
          description,
          amount,
          type,
          category: 'Transfer',
          referenceNumber: refNo,
          merchantFlag: false,
          sourceBank: 'Canara',
        });
      } else if (txs.length > 0 && line.length > 0) {
        const lastTx = txs[txs.length - 1];
        const rowText = line.join(' ').trim();
        if (
          !rowText.toLowerCase().includes('total') &&
          !rowText.toLowerCase().includes('balance') &&
          !rowText.toLowerCase().includes('particulars') &&
          !rowText.toLowerCase().includes('deposits') &&
          !rowText.toLowerCase().includes('withdrawals') &&
          rowText.length < 150
        ) {
          lastTx.description += ' ' + rowText;
          const ref = extractRefNumber(lastTx.description);
          if (ref) lastTx.referenceNumber = ref;
        }
      }
    }
    return txs;
  }
}

/**
 * AXIS BANK PARSER
 */
export class AxisParser implements BankParser {
  parse(lines: string[][]): Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] {
    const txs: Omit<Transaction, 'id' | 'linkedPersonId' | 'isConfirmed'>[] = [];
    let isHeaderPassed = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length === 0) continue;

      if (!isHeaderPassed) {
        const rowText = line.join(' ').toLowerCase();
        if (
          isHeaderRow(rowText) || 
          (rowText.includes('transaction description') || (rowText.includes('particulars') && rowText.includes('amount')))
        ) {
          isHeaderPassed = true;
          continue;
        }
        
        // Fallback
        const hasDateIdx = findDateIdx(line);
        if (hasDateIdx !== -1) {
          const numbersCount = line.filter((cell, idx) => idx > hasDateIdx && cleanAmount(cell) !== null).length;
          if (numbersCount >= 1) {
            isHeaderPassed = true;
          } else {
            continue;
          }
        } else {
          continue;
        }
      }

      const dateIdx = findDateIdx(line);
      if (dateIdx !== -1) {
        const date = parseDateString(line[dateIdx]);
        let description = '';
        let refNo: string | undefined;
        let amount = 0;
        let type: 'DEBIT' | 'CREDIT' = 'DEBIT';

        // Axis: Date, Value Date, Description, Ref No, Amount, Dr/Cr, Balance
        const numbers: { val: number; index: number }[] = [];
        line.forEach((cell, idx) => {
          if (idx > dateIdx) {
            const amt = cleanAmount(cell);
            if (amt !== null) {
              numbers.push({ val: amt, index: idx });
            }
          }
        });

        const descParts: string[] = [];
        for (let j = dateIdx + 2; j < line.length; j++) { // Skip value date
          if (numbers.some(n => n.index === j)) break;
          if (line[j] === 'Dr' || line[j] === 'Cr') break;
          descParts.push(line[j]);
        }
        description = descParts.join(' ').trim();

        const typeCell = line.find(cell => cell === 'Dr' || cell === 'Cr');
        if (typeCell) {
          type = typeCell === 'Dr' ? 'DEBIT' : 'CREDIT';
        }

        if (numbers.length >= 2) {
          amount = numbers[numbers.length - 2].val;
          if (!typeCell) {
            if (description.toLowerCase().includes('credited') || description.toLowerCase().includes('received')) {
              type = 'CREDIT';
            }
          }
        } else if (numbers.length === 1) {
          amount = numbers[0].val;
          if (!typeCell) {
            if (description.toLowerCase().includes('credited') || description.toLowerCase().includes('received')) {
              type = 'CREDIT';
            }
          }
        }

        refNo = extractRefNumber(description);

        txs.push({
          date,
          description,
          amount,
          type,
          category: 'Transfer',
          referenceNumber: refNo,
          merchantFlag: false,
          sourceBank: 'Axis',
        });
      } else if (txs.length > 0 && line.length > 0) {
        const lastTx = txs[txs.length - 1];
        const rowText = line.join(' ').trim();
        if (
          !rowText.toLowerCase().includes('total') &&
          !rowText.toLowerCase().includes('axis') &&
          rowText.length < 150
        ) {
          lastTx.description += ' ' + rowText;
          const ref = extractRefNumber(lastTx.description);
          if (ref) lastTx.referenceNumber = ref;
        }
      }
    }
    return txs;
  }
}

/**
 * PARSER LOADER FACTORY
 */
export function getParser(bankType: string): BankParser {
  switch (bankType.toUpperCase()) {
    case 'SBI':
      return new SBIParser();
    case 'HDFC':
      return new HDFCParser();
    case 'ICICI':
      return new ICICIParser();
    case 'FEDERAL':
      return new FederalParser();
    case 'CANARA':
      return new CanaraParser();
    case 'AXIS':
      return new AxisParser();
    default:
      throw new Error(`Unsupported bank: ${bankType}`);
  }
}
