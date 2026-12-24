// Small CSV reader (quotes, commas/newlines inside quotes, BOM, CRLF) + helpers.
export function parseCsv(text) {
  text = String(text).replace(/^﻿/, '');
  // Excel in some regions saves with ';' - detect from the header line.
  const head = text.split(/\r?\n/, 1)[0] || '';
  const delim = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const clean = rows.filter((r) => r.some((x) => x.trim() !== ''));
  if (!clean.length) return [];
  const keys = clean[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  return clean.slice(1).map((r, i) => {
    const o = { _line: i + 2 };
    keys.forEach((k, j) => { if (k) o[k] = (r[j] ?? '').trim(); });
    return o;
  });
}

export const readFileText = (file) =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('Could not read the file'));
    fr.readAsText(file);
  });

export function downloadCsv(filename, text) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Rows (arrays) to CSV text. Quotes cells that need it and defuses spreadsheet formulas.
export function toCsv(rows) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
