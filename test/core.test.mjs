import test from 'node:test'; import assert from 'node:assert/strict';
import { balance, status, bucket, ageing, lateFee, nextReminder, queue, draft, clients, statement, fromRows } from '../lib/core.js';
const T = '2026-03-01';
const inv = (o = {}) => ({ id: 'i', number: 'INV-7', client: 'Acme', contact: 'Ravi Shah', issued: '2026-01-15', due: '2026-02-14', amount: 1000, currency: 'USD', payments: [], reminders: [], ...o });

test('balance, status and buckets', () => {
  assert.equal(balance(inv({ payments: [{ date: T, amount: 400 }] })), 600);
  assert.equal(status(inv(), T), 'overdue'); assert.equal(status(inv({ payments: [{ amount: 1000 }] }), T), 'paid');
  assert.equal(status(inv({ payments: [{ amount: 100 }] }), T), 'partial-overdue'); assert.equal(status(inv({ due: '2026-03-10' }), T), 'open');
  assert.equal(bucket(inv(), T), '1-30'); assert.equal(bucket(inv({ due: '2025-11-01' }), T), '90+'); assert.equal(bucket(inv({ due: '2026-03-02' }), T), 'current');
});
test('ageing sums per currency and skips disputes', () => {
  const a = ageing([inv(), inv({ due: '2025-12-20', amount: 500 }), inv({ currency: 'INR', amount: 9000 }), inv({ disputed: true })], T);
  assert.equal(a.USD['1-30'], 1000); assert.equal(a.USD['61-90'], 500); assert.equal(a.INR['1-30'], 9000);
});
test('late fee is pro-rated after grace', () => {
  assert.equal(lateFee(inv(), T, { rate: 2, grace: 0 }), 10); // 15 days of 2%/30d on 1000
  assert.equal(lateFee(inv(), T, { rate: 2, grace: 15 }), 0);
  assert.equal(lateFee(inv(), T, { rate: 0, flat: 25 }), 25);
});
test('reminders: latest reached stage, no repeats, no nagging', () => {
  assert.equal(nextReminder(inv(), T).key, 'second');
  assert.equal(nextReminder(inv({ reminders: [{ stage: 'second', date: '2026-02-28' }] }), T), null);
  assert.equal(nextReminder(inv({ reminders: [{ stage: 'gentle', date: '2026-02-15' }] }), T).key, 'second');
  assert.equal(nextReminder(inv({ reminders: [{ stage: 'gentle', date: '2026-02-27' }] }), T), null, 'last reminder < 3 days ago');
  assert.equal(nextReminder(inv({ due: '2026-03-03' }), T).key, 'pre');
  assert.equal(nextReminder(inv({ due: '2026-03-20' }), T), null);
  assert.equal(nextReminder(inv({ paused: true }), T), null);
});
test('queue orders by days overdue', () => {
  const q = queue([inv({ id: 'a' }), inv({ id: 'b', due: '2026-01-01' }), inv({ id: 'c', payments: [{ amount: 1000 }] })], T);
  assert.deepEqual(q.map(x => x.inv.id), ['b', 'a']);
});
test('draft fills balance, days and late fee', () => {
  const d = draft(inv({ payments: [{ amount: 250 }] }), { subject: '{number} {days}', body: 'Hi {client}, {balance}.{latefee}' }, T, { policy: { rate: 2 } });
  assert.equal(d.subject, 'INV-7 15'); assert.match(d.body, /^Hi Ravi, USD 750\. Under our terms a late fee of USD 7\.5/);
});
test('client summary with average days late', () => {
  const c = clients([inv(), inv({ due: '2026-01-01', payments: [{ date: '2026-01-11', amount: 1000 }] })], T)[0];
  assert.equal(c.outstanding.USD, 1000); assert.equal(c.avgLate, 10); assert.equal(c.open, 1);
});
test('statement and CSV import', () => {
  assert.match(statement('Acme', [inv()], T), /\*\*Total due:\*\* USD 1000/);
  const { invoices, skipped } = fromRows([{ client: 'A', due: '2026-01-01', amount: '1,200', paid: '200' }, { client: 'B', due: 'x', amount: 5 }], () => 'id');
  assert.equal(balance(invoices[0]), 1000); assert.equal(skipped[0].line, 3);
});
