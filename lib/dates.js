// Date helpers on ISO yyyy-mm-dd strings, computed in UTC so time zones never shift a day.
export const toDay = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export const fromDay = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const addDays = (s, n) => fromDay(toDay(s) + n);
export const diffDays = (a, b) => toDay(a) - toDay(b);
export const today = () => { const d = new Date(); return fromDay(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
export const isISO = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !isNaN(toDay(s));
