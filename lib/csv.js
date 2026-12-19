// Small RFC 4180 CSV parser/writer shared by the apps.
export function parseCSV(text) {
  const rows = []; let row = []; let f = ''; let q = false;
  text = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = ''; if (row.some(v => v !== '')) rows.push(row); row = [];
    } else f += c;
  }
  row.push(f); if (row.some(v => v !== '')) rows.push(row);
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}
export function toCSV(objs, cols) {
  cols = cols || [...new Set(objs.flatMap(o => Object.keys(o)))];
  const esc = v => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [cols.join(','), ...objs.map(o => cols.map(c => esc(o[c])).join(','))].join('\n') + '\n';
}
