# InvoiceChase

**Get paid on time without awkward chasing.** InvoiceChase tracks what you're owed and tells you who to remind today. It writes the reminder at the right tone (friendly, then firm, then final) and opens it in email or WhatsApp.

## Features

- **Reminder queue.** Six escalating stages: 3 days before the due date, then 1, 7, 14, 30 and 45 days overdue. It sends only the latest stage reached, skips stages already sent, and never nags more than once every 3 days.
- **Ready-to-send messages** with the balance, days overdue and any accrued late fee filled in. Open them in email or WhatsApp, or copy.
- **Partial payments.** Record payments and the balance and status update.
- **Dispute and pause.** A disputed or paused invoice drops out of the queue and the ageing totals.
- **Late fees.** Set a % per 30 days pro-rated by day, a grace period, and/or a flat fee. Shown per invoice and mentioned in later reminders.
- **Ageing report.** Current, 1–30, 31–60, 61–90 and 90+ days, per currency.
- **Client view.** Outstanding, overdue, and how late each client usually pays.
- **Statements of account** per client (Markdown, copy, or download).
- **CSV import/export** and JSON backup. All data stays in your browser.

## Run it

```bash
git clone https://github.com/dabeeruhlaq12-cell/invoicechase && cd invoicechase
python3 -m http.server 8000   # open http://localhost:8000 → Settings & data → Load sample data
npm test                      # Node 18+, no installs
```

## Layout

```
lib/core.js   balances, statuses, ageing, late fees, reminder stages, statements (tested)
app.js        interface
```

## Licence

Source-available. All rights reserved. See [LICENSE](LICENSE).
