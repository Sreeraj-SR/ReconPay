import { jsPDF } from 'jspdf';

/**
 * Downloads data as a CSV file locally in the browser.
 */
export function exportToCSV(headers: string[], rows: string[][], fileName: string) {
  const csvContent = [
    headers.map(h => `"${h.replace(/"/g, '""')}"`).join(','),
    ...rows.map(row => row.map(cell => `"${(cell || '').replace(/"/g, '""')}"`).join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${fileName}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Generates and downloads a clean PDF report using jsPDF.
 */
export function exportToPDF(
  title: string,
  headers: string[],
  rows: string[][],
  fileName: string
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;

  // Header banner
  doc.setFillColor(17, 24, 39); // Slate-900 / Zinc-900
  doc.rect(0, 0, pageWidth, 40, 'F');

  // Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('ReconPay - Statement Analysis', margin, 18);

  // Subtitle
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(209, 213, 219);
  doc.text(`${title} | Generated: ${new Date().toLocaleDateString()}`, margin, 28);
  
  // Reset text color for body
  doc.setTextColor(17, 24, 39);
  let y = 52;

  // Table Headers
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(10);
  
  // Calculate column widths dynamically
  const colCount = headers.length;
  const tableWidth = pageWidth - (margin * 2);
  const colWidth = tableWidth / colCount;

  // Draw Header background row
  doc.setFillColor(243, 244, 246); // Gray-100
  doc.rect(margin, y - 5, tableWidth, 8, 'F');
  doc.setTextColor(55, 65, 81); // Gray-700

  // Draw Headers text
  headers.forEach((h, idx) => {
    doc.text(h, margin + (idx * colWidth) + 2, y);
  });
  
  y += 8;
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 99); // Gray-600

  // Draw Rows
  rows.forEach((row) => {
    // Check page overflow
    if (y > pageHeight - margin) {
      doc.addPage();
      y = 20;
      
      // Redraw table headers on new page
      doc.setFillColor(243, 244, 246);
      doc.rect(margin, y - 5, tableWidth, 8, 'F');
      doc.setTextColor(55, 65, 81);
      doc.setFont('Helvetica', 'bold');
      headers.forEach((h, idx) => {
        doc.text(h, margin + (idx * colWidth) + 2, y);
      });
      y += 8;
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(75, 85, 99);
    }

    // Row alternating background
    doc.setFillColor(255, 255, 255);
    doc.rect(margin, y - 4, tableWidth, 6, 'F');

    row.forEach((cell, idx) => {
      // Limit cell string length to fit width
      const cellText = String(cell || '');
      const maxCharLen = Math.floor(colWidth * 0.4); 
      const truncated = cellText.length > maxCharLen ? cellText.substring(0, maxCharLen - 3) + '...' : cellText;
      doc.text(truncated, margin + (idx * colWidth) + 2, y);
    });

    // Draw thin line divider
    doc.setDrawColor(229, 231, 235); // Gray-200
    doc.line(margin, y + 2, margin + tableWidth, y + 2);

    y += 7;
  });

  // Footer note
  const finalY = Math.min(y + 15, pageHeight - margin);
  doc.setFont('Helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(156, 163, 175);
  doc.text('ReconPay is a client-side utility tool. Data remains strictly private on your device.', margin, finalY);

  doc.save(`${fileName}.pdf`);
}
