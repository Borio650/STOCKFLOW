import type { CurrencyCode, MovementType, StockStatus } from '../types/stockflow.ts';

export function formatMoney(amount: number, currency: CurrencyCode = 'XOF'): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  }).format(rounded);

  switch (currency) {
    case 'XOF':
    case 'XAF':
      return `${formatted} FCFA`;
    case 'EUR':
      return `${formatted} €`;
    case 'USD':
      return `$${formatted}`;
    case 'MAD':
      return `${formatted} MAD`;
    case 'GNF':
      return `${formatted} GNF`;
  }
}

export function formatQuantity(qty: number): string {
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 2,
  }).format(qty);
}

export function formatDateTimeLocal(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShort(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getTodayInputDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function emailToKey(email: string): string {
  const bytes = new TextEncoder().encode(email.trim().toLowerCase());
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function sanitizeImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  return undefined;
}

export function getStatusLabel(status: StockStatus): string {
  switch (status) {
    case 'IN_STOCK':
      return 'Disponible';
    case 'LOW_STOCK':
      return 'Stock faible';
    case 'OUT_OF_STOCK':
      return 'Rupture';
  }
}

export function getMovementLabel(type: MovementType): string {
  switch (type) {
    case 'OPENING':
      return 'Stock initial';
    case 'IN':
      return 'Entrée';
    case 'OUT':
      return 'Sortie';
    case 'ADJUSTMENT':
      return 'Régularisation';
  }
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[;"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(filename, blob);
}

export function downloadExcelHtml(
  filename: string,
  title: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escapeHtml = (s: string | number) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head><meta charset="UTF-8" /></head>
<body>
  <table>
    <thead>
      <tr><th colspan="${headers.length}" style="font-weight:bold;font-size:14px;">${escapeHtml(title)}</th></tr>
      <tr>${headers.map((h) => `<th style="font-weight:bold;background:#172B4D;color:#FFFFFF;">${escapeHtml(h)}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}
    </tbody>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  triggerDownload(filename, blob);
}

function pdfAscii(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function downloadSimplePdf(
  filename: string,
  title: string,
  subtitle: string,
  lines: string[]
): void {
  const pageLines = 44;
  const chunks: string[][] = [];
  for (let i = 0; i < lines.length; i += pageLines) {
    chunks.push(lines.slice(i, i + pageLines));
  }
  if (chunks.length === 0) {
    chunks.push(['Aucune donnee a afficher.']);
  }

  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const fontObj = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldObj = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pagesChildren: number[] = [];

  for (let p = 0; p < chunks.length; p++) {
    const streamParts: string[] = [];
    streamParts.push('BT');
    streamParts.push(`/F2 15 Tf 42 790 Td (${pdfAscii(title)}) Tj`);
    streamParts.push(`/F1 9 Tf 0 -18 Td (${pdfAscii(subtitle)} - Page ${p + 1}/${chunks.length}) Tj`);
    streamParts.push('/F1 9 Tf 0 -22 Td');
    for (const line of chunks[p]) {
      streamParts.push(`(${pdfAscii(line.slice(0, 105))}) Tj 0 -15 Td`);
    }
    streamParts.push('ET');
    const content = streamParts.join('\n');
    const contentObj = addObj(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const pageObj = addObj(
      `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontObj} 0 R /F2 ${fontBoldObj} 0 R >> >> /Contents ${contentObj} 0 R >>`
    );
    pagesChildren.push(pageObj);
  }

  const pagesObj = addObj(
    `<< /Type /Pages /Kids [${pagesChildren.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesChildren.length} >>`
  );

  for (const pageId of pagesChildren) {
    objects[pageId - 1] = objects[pageId - 1].replace('/Parent 0 0 R', `/Parent ${pagesObj} 0 R`);
  }

  const catalogObj = addObj(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogObj} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const blob = new Blob([pdf], { type: 'application/pdf' });
  triggerDownload(filename, blob);
}

function triggerDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
