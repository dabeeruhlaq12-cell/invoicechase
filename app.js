import { STAGES, balance, status, ageing, lateFee, queue, draft, clients, statement, CSV_COLUMNS, fromRows, paid } from './lib/core.js';
import { makeStore, download, esc, uid, money } from './lib/store.js';
import { parseCSV, toCSV } from './lib/csv.js';
import { today, addDays } from './lib/dates.js';
const $ = s => document.querySelector(s);
const store = makeStore('invoicechase.v1', { invoices: [], sender: '', policy: { rate: 0, grace: 0, flat: 0 } });
let S = store.load(); const save = () => { store.save(S); render(); };
const T = () => today(), find = id => S.invoices.find(i => i.id === id);
const sumMap = m => Object.entries(m).map(([c, v]) => money(v, c)).join(' + ') || money(0);
const ctx = () => ({ sender: S.sender, fmt: money, policy: S.policy });

function render() {
  const t = T(), q = queue(S.invoices, t), open = S.invoices.filter(i => balance(i) > 0 && !i.disputed);
  const tot = {}, od = {}; open.forEach(i => { tot[i.currency] = (tot[i.currency] || 0) + balance(i); if (i.due < t) od[i.currency] = (od[i.currency] || 0) + balance(i); });
  $('#stats').innerHTML = [['Reminders to send', q.length], ['Outstanding', sumMap(tot)], ['Overdue', sumMap(od)], ['Overdue invoices', open.filter(i => i.due < t).length]].map(([k, v]) => `<div class="card stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');
  $('#queue').innerHTML = q.length ? q.map(({ inv, stage, days }) => { const d = draft(inv, stage, t, ctx()); const wa = inv.phone ? `https://wa.me/${inv.phone.replace(/\D/g, '')}?text=${encodeURIComponent(d.body)}` : '';
    return `<div class="card" style="margin-bottom:12px"><strong>${esc(inv.client)}</strong> · ${esc(inv.number)} · ${money(balance(inv), inv.currency)} <span class="pill ${days > 0 ? 'bad' : ''}">${days > 0 ? days + ' days overdue' : 'due ' + inv.due}</span> <span class="muted">· ${stage.name}</span>
    <p><strong>${esc(d.subject)}</strong></p><div class="draft">${esc(d.body)}</div><div class="row" style="margin-top:10px">
    ${inv.email ? `<a class="btn auto" href="mailto:${esc(inv.email)}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}">Open in email</a>` : ''}${wa ? `<a class="btn auto" target="_blank" rel="noopener" href="${esc(wa)}">WhatsApp</a>` : ''}
    <button class="auto" data-copy="${inv.id}" data-stage="${stage.key}">Copy</button><span></span><button class="auto primary" data-sent="${inv.id}" data-stage="${stage.key}">Mark sent</button><button class="auto" data-pay="${inv.id}">Record payment</button><button class="auto" data-pause="${inv.id}">Pause</button></div></div>`; }).join('')
    : `<div class="card empty">No reminders due today.${S.invoices.length ? '' : ' Add an invoice or load the sample data in Settings &amp; data.'}</div>`;
  const cls = { paid: 'good', overdue: 'bad', 'partial-overdue': 'bad', disputed: 'warn', partial: 'warn' };
  $('#list').innerHTML = `<div class="card">${S.invoices.length ? `<table><tr><th>Invoice</th><th>Client</th><th>Due</th><th class="right">Amount</th><th class="right">Balance</th><th>Status</th><th>Reminders</th><th></th></tr>${[...S.invoices].sort((a, b) => a.due.localeCompare(b.due)).map(i => { const st = status(i, t); const fee = lateFee(i, t, S.policy);
    return `<tr><td>${esc(i.number)}</td><td>${esc(i.client)}</td><td>${i.due}</td><td class="right">${money(+i.amount, i.currency)}</td><td class="right">${money(balance(i), i.currency)}${fee ? `<div class="muted">+${money(fee, i.currency)} late fee</div>` : ''}</td><td><span class="pill ${cls[st] || ''}">${st}${i.paused ? ' · paused' : ''}</span></td><td>${(i.reminders || []).length}</td>
    <td><button class="small" data-pay="${i.id}">Payment</button> <button class="small" data-edit="${i.id}">Edit</button> <button class="small" data-dispute="${i.id}">${i.disputed ? 'Undispute' : 'Dispute'}</button> <button class="small" data-pause="${i.id}">${i.paused ? 'Resume' : 'Pause'}</button> <button class="small" data-del="${i.id}">Delete</button></td></tr>`; }).join('')}</table>` : '<div class="empty">No invoices yet.</div>'}</div>`;
  const ag = ageing(S.invoices, t), cl = clients(S.invoices, t);
  $('#age').innerHTML = `<div class="card"><h2>Ageing</h2>${Object.keys(ag).length ? `<table><tr><th>Currency</th><th class="right">Current</th><th class="right">1–30</th><th class="right">31–60</th><th class="right">61–90</th><th class="right">90+</th></tr>${Object.entries(ag).map(([c, b]) => `<tr><td>${c}</td>${['current', '1-30', '31-60', '61-90', '90+'].map(k => `<td class="right">${b[k] ? money(b[k], c) : '–'}</td>`).join('')}</tr>`).join('')}</table>` : '<div class="empty">Nothing outstanding.</div>'}</div>
  <div class="card" style="margin-top:16px"><h2>Clients</h2><table><tr><th>Client</th><th class="right">Outstanding</th><th class="right">Overdue</th><th>Open</th><th>Usually pays</th><th></th></tr>${cl.map(c => `<tr><td>${esc(c.client)}</td><td class="right">${sumMap(c.outstanding)}</td><td class="right">${sumMap(c.overdue)}</td><td>${c.open}</td><td>${c.avgLate == null ? '–' : c.avgLate <= 0 ? 'on time' : c.avgLate + ' days late'}</td><td><button class="small" data-stmt="${esc(c.client)}">Statement</button></td></tr>`).join('')}</table></div>`;
  $('#sender').value = S.sender || ''; $('#rate').value = S.policy.rate; $('#grace').value = S.policy.grace; $('#flat').value = S.policy.flat;
}
let editing = null, paying = null;
function openForm(i) { editing = i || null; const f = $('#form'); f.reset(); const v = i || { issued: T(), due: addDays(T(), 30), currency: S.invoices.at(-1)?.currency || 'USD', number: 'INV-' + String(S.invoices.length + 1).padStart(4, '0') }; for (const el of f.elements) if (el.name && v[el.name] != null) el.value = v[el.name]; $('#dlg').showModal(); }
$('#newBtn').onclick = () => openForm();
$('#dlg').addEventListener('close', () => { if ($('#dlg').returnValue !== 'ok') return; const d = Object.fromEntries(new FormData($('#form'))); d.amount = +d.amount; d.currency = (d.currency || 'USD').toUpperCase(); if (editing) Object.assign(editing, d); else S.invoices.push({ id: uid(), payments: [], reminders: [], ...d }); save(); });
$('#payDlg').addEventListener('close', () => { if ($('#payDlg').returnValue !== 'ok' || !paying) return; const a = +$('#payAmt').value; if (a > 0) paying.payments.push({ date: $('#payDate').value || T(), amount: a }); save(); });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.t) { document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); ['queue', 'list', 'age', 'settings'].forEach(s => $('#' + s).classList.toggle('hide', s !== d.t)); }
  if (d.sent) { find(d.sent).reminders.push({ stage: d.stage, date: T() }); save(); }
  if (d.copy) { const i = find(d.copy), dr = draft(i, STAGES.find(s => s.key === d.stage), T(), ctx()); navigator.clipboard?.writeText(dr.subject + '\n\n' + dr.body); b.textContent = 'Copied'; }
  if (d.pay) { paying = find(d.pay); $('#payDate').value = T(); $('#payAmt').value = balance(paying); $('#payDlg').showModal(); }
  if (d.pause) { const i = find(d.pause); i.paused = !i.paused; save(); }
  if (d.dispute) { const i = find(d.dispute); i.disputed = !i.disputed; save(); }
  if (d.edit) openForm(find(d.edit));
  if (d.del && confirm('Delete this invoice?')) { S.invoices = S.invoices.filter(i => i.id !== d.del); save(); }
  if (d.stmt) { $('#stOut').textContent = statement(d.stmt, S.invoices, T(), money); $('#stDlg').dataset.client = d.stmt; $('#stDlg').showModal(); }
});
$('#stCopy').onclick = () => navigator.clipboard?.writeText($('#stOut').textContent);
$('#stDl').onclick = () => download(`statement-${$('#stDlg').dataset.client}.md`, $('#stOut').textContent);
$('#saveSet').onclick = () => { S.sender = $('#sender').value.trim(); S.policy = { rate: +$('#rate').value || 0, grace: +$('#grace').value || 0, flat: +$('#flat').value || 0 }; save(); };
$('#csvFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const { invoices, skipped } = fromRows(parseCSV(await f.text()), uid); S.invoices.push(...invoices); save(); $('#importMsg').textContent = `Imported ${invoices.length}.` + (skipped.length ? ' Skipped: ' + skipped.map(s => `line ${s.line} (${s.reason})`).join(', ') : ''); };
$('#expCsv').onclick = () => download('invoices.csv', toCSV(S.invoices.map(i => ({ ...i, paid: paid(i) })), CSV_COLUMNS), 'text/csv');
$('#expJson').onclick = () => download('invoicechase-backup.json', JSON.stringify(S, null, 2), 'application/json');
$('#restore').onchange = async e => { try { const v = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(v.invoices)) throw 0; S = v; save(); } catch { alert('Not an InvoiceChase backup.'); } };
$('#wipe').onclick = () => { if (confirm('Delete all invoices?')) { S.invoices = []; save(); } };
$('#sample').onclick = () => { const t = T(), mk = (number, client, contact, issuedAgo, dueAgo, amount, extra = {}) => ({ id: uid(), number, client, contact, email: 'accounts@example.com', phone: '', issued: addDays(t, -issuedAgo), due: addDays(t, -dueAgo), amount, currency: 'USD', payments: [], reminders: [], notes: '', ...extra });
  S.invoices.push(mk('INV-1041', 'Northwind Events', 'Maria Lopez', 40, 10, 3200), mk('INV-1042', 'Kestrel Foods', 'Aiko Tanaka', 75, 45, 5400, { payments: [{ date: addDays(t, -20), amount: 1400 }], reminders: [{ stage: 'gentle', date: addDays(t, -44) }, { stage: 'firm', date: addDays(t, -38) }] }), mk('INV-1043', 'Bluefin Studio', 'Sam Okafor', 28, -2, 1250), mk('INV-1038', 'Harbor Dental', 'Leo Brandt', 90, 60, 2100, { payments: [{ date: addDays(t, -52), amount: 2100 }] }), mk('INV-1044', 'Orbit Logistics', 'Priya Nair', 130, 100, 7800));
  S.policy = { rate: 1.5, grace: 7, flat: 0 }; save(); };
render();
