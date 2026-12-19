import { diffDays, isISO, addDays } from './dates.js';

export const STAGES = [
  { at: -3, key: 'pre', name: 'Friendly heads-up', subject: 'Invoice {number} is due on {due}', body: 'Hi {client},\n\nA quick heads-up that invoice {number} for {balance} is due on {due}. Payment details are on the invoice. Thanks!\n\n{sender}' },
  { at: 1, key: 'gentle', name: 'Gentle reminder', subject: 'Invoice {number} was due yesterday', body: 'Hi {client},\n\nInvoice {number} for {balance} was due on {due}. It may have slipped through. Could you let me know when it is scheduled?\n\n{sender}' },
  { at: 7, key: 'firm', name: 'Firm reminder', subject: 'Invoice {number} is {days} days overdue', body: 'Hi {client},\n\nInvoice {number} for {balance} is now {days} days overdue. Please arrange payment this week, or tell me if there is a problem with the invoice.\n\n{sender}' },
  { at: 14, key: 'second', name: 'Second notice', subject: 'Second notice: invoice {number}', body: 'Hi {client},\n\nThis is a second notice for invoice {number} ({balance}), {days} days overdue.{latefee} Please confirm a payment date by return.\n\n{sender}' },
  { at: 30, key: 'final', name: 'Final notice', subject: 'Final notice: invoice {number}', body: 'Hi {client},\n\nInvoice {number} ({balance}) is {days} days overdue and this is my final reminder before I pause further work and escalate.{latefee} Please pay or call me within 7 days.\n\n{sender}' },
  { at: 45, key: 'escalate', name: 'Escalation', subject: 'Invoice {number}: next steps', body: 'Hi {client},\n\nDespite earlier reminders, invoice {number} ({balance}) remains unpaid after {days} days. Unless payment is received within 7 days I will refer this for formal recovery.\n\n{sender}' },
];

export const paid = inv => (inv.payments || []).reduce((t, p) => t + (Number(p.amount) || 0), 0);
export const balance = inv => Math.round((Number(inv.amount) - paid(inv)) * 100) / 100;
export const daysOverdue = (inv, today) => isISO(inv.due) ? diffDays(today, inv.due) : 0;

export function status(inv, today) {
  if (inv.disputed) return 'disputed';
  const b = balance(inv);
  if (b <= 0) return 'paid';
  const d = daysOverdue(inv, today);
  if (d > 0) return paid(inv) > 0 ? 'partial-overdue' : 'overdue';
  return paid(inv) > 0 ? 'partial' : 'open';
}

export function bucket(inv, today) {
  if (balance(inv) <= 0) return null;
  const d = daysOverdue(inv, today);
  return d <= 0 ? 'current' : d <= 30 ? '1-30' : d <= 60 ? '31-60' : d <= 90 ? '61-90' : '90+';
}

/** Outstanding balance per ageing bucket and currency. */
export function ageing(invs, today) {
  const out = {};
  for (const inv of invs) { const b = bucket(inv, today); if (!b || inv.disputed) continue; const c = inv.currency || 'USD'; (out[c] ??= { current: 0, '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 })[b] += balance(inv); }
  return out;
}

/**
 * Late fee: `rate` % per 30 days, pro-rated by day, after `grace` days. Simple interest on the unpaid balance.
 * `flat` is added once the grace period has passed. Returns 0 when there is no policy.
 */
export function lateFee(inv, today, { rate = 0, grace = 0, flat = 0 } = {}) {
  const d = daysOverdue(inv, today) - grace; if (d <= 0 || balance(inv) <= 0) return 0;
  return Math.round((balance(inv) * (rate / 100) * (d / 30) + flat) * 100) / 100;
}

/** The latest stage whose day has come and that has not been sent yet; earlier missed stages are skipped. */
export function nextReminder(inv, today) {
  if (inv.disputed || inv.paused || balance(inv) <= 0 || !isISO(inv.due)) return null;
  const d = daysOverdue(inv, today), sent = new Set((inv.reminders || []).map(r => r.stage));
  const lastSent = Math.max(-99, ...STAGES.filter(s => sent.has(s.key)).map(s => s.at));
  const ready = STAGES.filter(s => s.at <= d && s.at > lastSent);
  if (!ready.length) return null;
  const st = ready[ready.length - 1];
  const lastDate = (inv.reminders || []).map(r => r.date).sort().pop();
  if (lastDate && diffDays(today, lastDate) < 3) return null; // never nag more than every 3 days
  return st;
}

export function queue(invs, today) {
  return invs.map(inv => ({ inv, stage: nextReminder(inv, today), days: daysOverdue(inv, today) })).filter(x => x.stage).sort((a, b) => b.days - a.days || balance(b.inv) - balance(a.inv));
}

export function draft(inv, stage, today, { sender = '', fmt = (n, c) => `${c} ${n}`, policy } = {}) {
  const fee = policy ? lateFee(inv, today, policy) : 0;
  const v = { client: (inv.contact || inv.client || '').split(' ')[0], number: inv.number || '', due: inv.due, balance: fmt(balance(inv), inv.currency), days: Math.max(0, daysOverdue(inv, today)), sender, latefee: fee > 0 ? ` Under our terms a late fee of ${fmt(fee, inv.currency)} has accrued so far.` : '' };
  const fill = s => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  return { subject: fill(stage.subject), body: fill(stage.body) };
}

/** Per client: outstanding, overdue, invoices, and average days paid after due (from fully paid invoices). */
export function clients(invs, today) {
  const m = new Map();
  for (const inv of invs) {
    const c = m.get(inv.client) || { client: inv.client, outstanding: {}, overdue: {}, open: 0, lateDays: [] }; m.set(inv.client, c);
    const b = balance(inv), cur = inv.currency || 'USD';
    if (b > 0) { c.open++; c.outstanding[cur] = (c.outstanding[cur] || 0) + b; if (daysOverdue(inv, today) > 0) c.overdue[cur] = (c.overdue[cur] || 0) + b; }
    else if (inv.payments?.length) { const last = inv.payments.map(p => p.date).filter(isISO).sort().pop(); if (last && isISO(inv.due)) c.lateDays.push(diffDays(last, inv.due)); }
  }
  return [...m.values()].map(c => ({ ...c, avgLate: c.lateDays.length ? Math.round(c.lateDays.reduce((a, b) => a + b, 0) / c.lateDays.length) : null }));
}

export function statement(client, invs, today, fmt = (n, c) => `${c} ${n}`) {
  const rows = invs.filter(i => i.client === client).sort((a, b) => a.issued.localeCompare(b.issued));
  const L = [`# Statement of account: ${client}`, `As of ${today}`, '', '| Invoice | Issued | Due | Amount | Paid | Balance | Status |', '|---|---|---|---:|---:|---:|---|'];
  for (const i of rows) L.push(`| ${i.number} | ${i.issued} | ${i.due} | ${fmt(+i.amount, i.currency)} | ${fmt(paid(i), i.currency)} | ${fmt(balance(i), i.currency)} | ${status(i, today)} |`);
  const tot = {}; rows.forEach(i => { const b = balance(i); if (b > 0) tot[i.currency] = (tot[i.currency] || 0) + b; });
  L.push('', `**Total due:** ${Object.entries(tot).map(([c, n]) => fmt(n, c)).join(' + ') || 'nothing'}`);
  return L.join('\n') + '\n';
}

export const CSV_COLUMNS = ['number', 'client', 'contact', 'email', 'phone', 'issued', 'due', 'amount', 'currency', 'paid', 'notes'];
export function fromRows(rows, uid) {
  const out = [], skipped = [];
  rows.forEach((r, i) => {
    const amount = Number(String(r.amount).replace(/[^\d.-]/g, ''));
    if (!r.client || !isISO(r.due) || !(amount > 0)) { skipped.push({ line: i + 2, reason: !r.client ? 'missing client' : !isISO(r.due) ? 'due must be YYYY-MM-DD' : 'amount must be > 0' }); return; }
    const pd = Number(String(r.paid || 0).replace(/[^\d.-]/g, '')) || 0;
    out.push({ id: uid(), number: r.number || `INV-${i + 1}`, client: r.client, contact: r.contact || '', email: r.email || '', phone: r.phone || '', issued: isISO(r.issued) ? r.issued : addDays(r.due, -30), due: r.due, amount, currency: (r.currency || 'USD').toUpperCase(), payments: pd ? [{ date: r.due, amount: pd, note: 'imported' }] : [], reminders: [], notes: r.notes || '' });
  });
  return { invoices: out, skipped };
}
