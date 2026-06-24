import * as pdfjsLib from 'pdfjs-dist';

// Configure the worker locally. Vite will compile this to a separate asset.
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Extracts text from a PDF file page by page, reconstructing lines by grouping items vertically.
 * 
 * @param file The PDF file to parse
 * @param password Optional password for encrypted PDFs
 * @returns A 2D array of lines: string[][] (each line contains words in left-to-right order)
 */
interface ColumnTemplate {
  columns: { name: string; start: number; end: number }[];
}

const BANK_TEMPLATES: Record<string, ColumnTemplate> = {
  SBI: {
    columns: [
      { name: 'txn_date', start: 0, end: 12 },
      { name: 'value_date', start: 12, end: 24 },
      { name: 'description', start: 24, end: 56 },
      { name: 'ref_chq', start: 56, end: 68 },
      { name: 'debit', start: 68, end: 79 },
      { name: 'credit', start: 79, end: 90 },
      { name: 'balance', start: 90, end: 100 }
    ]
  },
  HDFC: {
    columns: [
      { name: 'date', start: 0, end: 12 },
      { name: 'description', start: 12, end: 45 },
      { name: 'ref_chq', start: 45, end: 55 },
      { name: 'value_date', start: 55, end: 65 },
      { name: 'debit', start: 65, end: 77 },
      { name: 'credit', start: 77, end: 89 },
      { name: 'balance', start: 89, end: 100 }
    ]
  },
  ICICI: {
    columns: [
      { name: 'txn_date', start: 0, end: 12 },
      { name: 'value_date', start: 12, end: 24 },
      { name: 'cheque_no', start: 24, end: 34 },
      { name: 'description', start: 34, end: 70 },
      { name: 'amount', start: 70, end: 82 },
      { name: 'type', start: 82, end: 88 },
      { name: 'balance', start: 88, end: 100 }
    ]
  },
  FEDERAL: {
    columns: [
      { name: 'date', start: 0, end: 12 },
      { name: 'description', start: 12, end: 45 },
      { name: 'ref_chq', start: 45, end: 57 },
      { name: 'debit', start: 57, end: 71 },
      { name: 'credit', start: 71, end: 85 },
      { name: 'balance', start: 85, end: 100 }
    ]
  },
  CANARA: {
    columns: [
      { name: 'date', start: 0, end: 12 },
      { name: 'particulars', start: 12, end: 58 },
      { name: 'deposit', start: 58, end: 72 },
      { name: 'withdrawal', start: 72, end: 86 },
      { name: 'balance', start: 86, end: 100 }
    ]
  },
  AXIS: {
    columns: [
      { name: 'date', start: 0, end: 12 },
      { name: 'value_date', start: 12, end: 24 },
      { name: 'description', start: 24, end: 60 },
      { name: 'ref_no', start: 60, end: 72 },
      { name: 'amount', start: 72, end: 84 },
      { name: 'type', start: 84, end: 90 },
      { name: 'balance', start: 90, end: 100 }
    ]
  }
};

const STATIC_TEMPLATE_FIRST_BANKS = new Set(['CANARA']);

/**
 * Extracts text from a PDF file page by page, reconstructing lines by grouping items vertically.
 * 
 * @param file The PDF file to parse
 * @param password Optional password for encrypted PDFs
 * @param bankType Optional selected bank type to apply coordinate templates
 * @returns A 2D array of lines: string[][] (each line contains words in left-to-right order)
 */
interface GroupedCell {
  str: string;
  xStart: number;
  xEnd: number;
}

function groupRowIntoCells(items: TextItem[]): GroupedCell[] {
  if (items.length === 0) return [];
  
  // Sort items left-to-right
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const cells: GroupedCell[] = [];
  
  let currentCell = {
    str: sorted[0].str,
    xStart: sorted[0].x,
    xEnd: sorted[0].x + sorted[0].width
  };
  
  const gapTolerance = 15; // horizontal pixels gap allowed within a single column cell
  
  for (let i = 1; i < sorted.length; i++) {
    const item = sorted[i];
    if (item.x - currentCell.xEnd < gapTolerance) {
      currentCell.str += ' ' + item.str;
      currentCell.xEnd = Math.max(currentCell.xEnd, item.x + item.width);
    } else {
      cells.push(currentCell);
      currentCell = {
        str: item.str,
        xStart: item.x,
        xEnd: item.x + item.width
      };
    }
  }
  cells.push(currentCell);
  return cells;
}

function getHeaderScore(cells: GroupedCell[]): number {
  let score = 0;
  const keywords = [
    'date', 'particulars', 'description', 'narration', 'remarks', 
    'debit', 'credit', 'withdrawal', 'deposit', 'balance', 
    'amount', 'ref', 'chq', 'cheque', 'reference', 'txn', 'value'
  ];
  
  for (const cell of cells) {
    const text = cell.str.toLowerCase();
    if (keywords.some(kw => text.includes(kw))) {
      score++;
    }
  }
  return score;
}

/**
 * Extracts text from a PDF file page by page, reconstructing lines by grouping items vertically.
 * 
 * @param file The PDF file to parse
 * @param password Optional password for encrypted PDFs
 * @param bankType Optional selected bank type to apply coordinate templates
 * @returns A 2D array of lines: string[][] (each line contains words in left-to-right order)
 */
export async function extractPDFLines(
  file: File, 
  password?: string, 
  bankType?: string
): Promise<string[][]> {
  const arrayBuffer = await file.arrayBuffer();
  const normalizedBankType = bankType?.toUpperCase();
  
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: arrayBuffer,
      password: password,
      useSystemFonts: true,
      disableFontFace: true, // Speeds up parsing and prevents font loading issues
    });

    const pdf = await loadingTask.promise;
    const allLines: string[][] = [];

    let stickyBoundaries: number[] | null = null;
    let stickyHeaderCount = 0;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const viewport = page.getViewport({ scale: 1.0 });
      const pageWidth = viewport.width || 595;
      
      const items: TextItem[] = textContent.items
        .filter((item: any) => item.str !== undefined && item.str.trim() !== '')
        .map((item: any) => ({
          str: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width,
          height: item.height,
        }));

      // Sort items by y coordinate descending first (from top to bottom of page)
      items.sort((a, b) => b.y - a.y);

      // Group text items into rows based on vertical coordinate 'y'
      const rowTolerance = 4; // pixels tolerance for items on the same horizontal line
      const rows: { y: number; items: TextItem[] }[] = [];

      for (const item of items) {
        // Since items are sorted by y, the item is either in the last group or starts a new group
        if (rows.length > 0 && Math.abs(rows[rows.length - 1].y - item.y) < rowTolerance) {
          rows[rows.length - 1].items.push(item);
        } else {
          rows.push({ y: item.y, items: [item] });
        }
      }

      // 1. Scan rows on this page to find a header row
      let pageBoundaries: number[] | null = null;
      let pageHeaderCellsCount = 0;

      if (!normalizedBankType || !STATIC_TEMPLATE_FIRST_BANKS.has(normalizedBankType)) {
        for (const row of rows) {
          const cells = groupRowIntoCells(row.items);
          const score = getHeaderScore(cells);
          if (score >= 3) {
            // Found header! Calculate boundaries
            const boundaries: number[] = [];
            for (let i = 0; i < cells.length - 1; i++) {
              const mid = (cells[i].xEnd + cells[i + 1].xStart) / 2;
              boundaries.push(mid);
            }
            pageBoundaries = boundaries;
            pageHeaderCellsCount = cells.length;
            
            // Save as sticky for subsequent pages
            stickyBoundaries = boundaries;
            stickyHeaderCount = cells.length;
            break; 
          }
        }
      }

      // Use page boundaries, or fall back to sticky boundaries from a previous page
      const activeBoundaries = pageBoundaries || stickyBoundaries;
      const activeHeaderCount = pageHeaderCellsCount || stickyHeaderCount;

      // Group items within each row
      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);

        if (activeBoundaries && activeHeaderCount > 0) {
          // Dynamic Header mapping
          const colArray: string[] = new Array(activeHeaderCount).fill('');

          for (const item of row.items) {
            const xCenter = item.x + item.width / 2;
            
            // Find column index based on boundaries
            let colIndex = activeBoundaries.findIndex(b => xCenter < b);
            if (colIndex === -1) {
              colIndex = activeHeaderCount - 1;
            }

            colArray[colIndex] = colArray[colIndex] 
              ? (colArray[colIndex] + ' ' + item.str.trim()) 
              : item.str.trim();
          }

          if (colArray.some(cell => cell !== '')) {
            allLines.push(colArray);
          }
        } else {
          // Fallback to static templates or standard flow
          const template = normalizedBankType ? BANK_TEMPLATES[normalizedBankType] : null;

          if (template && template.columns.length > 0) {
            const colArray: string[] = new Array(template.columns.length).fill('');

            for (const item of row.items) {
              const pctCenter = ((item.x + item.width / 2) / pageWidth) * 100;
              let colIndex = template.columns.findIndex(col => pctCenter >= col.start && pctCenter < col.end);
              if (colIndex === -1) {
                if (pctCenter < template.columns[0].start) {
                  colIndex = 0;
                } else {
                  colIndex = template.columns.length - 1;
                }
              }
              colArray[colIndex] = colArray[colIndex] 
                ? (colArray[colIndex] + ' ' + item.str.trim()) 
                : item.str.trim();
            }

            if (colArray.some(cell => cell !== '')) {
              allLines.push(colArray);
            }
          } else {
            // Fallback to standard left-to-right extraction
            const lineContent = row.items.map(item => item.str.trim());
            if (lineContent.length > 0) {
              allLines.push(lineContent);
            }
          }
        }
      }
    }

    return allLines;
  } catch (error: any) {
    if (error.name === 'PasswordException' || error.code === 1) {
      throw new Error('PASSWORD_REQUIRED');
    }
    if (error.message && error.message.includes('Incorrect password')) {
      throw new Error('PASSWORD_INCORRECT');
    }
    throw error;
  }
}

/**
 * Parses raw CSV string data into standard cells grid.
 */
export function parseCSV(text: string): string[][] {
  const lines: string[][] = [];
  let row: string[] = [];
  let inQuotes = false;
  let currentVal = '';

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentVal += '"';
        i++; // skip next quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(currentVal.trim());
      currentVal = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++; // skip \n
      }
      row.push(currentVal.trim());
      if (row.length > 0 && row.some(cell => cell !== '')) {
        lines.push(row);
      }
      row = [];
      currentVal = '';
    } else {
      currentVal += char;
    }
  }

  if (currentVal !== '' || row.length > 0) {
    row.push(currentVal.trim());
    lines.push(row);
  }

  return lines;
}

/**
 * Reads a CSV file and returns 2D row/cell lines.
 */
export async function extractCSVLines(file: File): Promise<string[][]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        resolve(parseCSV(text));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read CSV file.'));
    reader.readAsText(file);
  });
}
