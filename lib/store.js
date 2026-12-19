// localStorage-backed state with JSON backup/restore. Falls back to memory if storage is blocked.
export function makeStore(key, initial) {
  let mem = null;
  const load = () => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : structuredClone(initial); } catch { return mem ?? structuredClone(initial); } };
  const save = v => { mem = v; try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
  return { load, save };
}
export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const money = (n, cur = 'USD') => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n || 0); } catch { return cur + ' ' + Math.round(n || 0); } };
