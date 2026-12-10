# Expense Management: completion report

Follows `01-expense-audit.md`. All ten questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 receipts | PDF, PNG or JPEG up to 5 MB, checked by content, stored in the database, readable by the owner and managers; needed from ₹500 |
| Q2 limits | ₹5,00,000 per claim; above ₹50,000 two different managers |
| Q3 age | 90 days |
| Q4 duplicates | warning that must be confirmed; marked for managers |
| Q5 corrections | edit or withdraw while open |
| Q6 questions | "return for changes" with a note; rejection stays final |
| Q7 payment | mark paid with a reference, singly or several at once, all or none |
| Q8 managers' claims | managers claim; another manager decides and pays |
| Q9 export | CSV of approved and paid claims by date, safe to open in a spreadsheet |
| Q10 photos | removed |

Also: configurable time zone, `/api/health`, `X-Request-Id`, history for every claim, paging and totals in SQL, enums stored as text with a one-time upgrade.

## One choice to know about

"A receipt is required from ₹500" is enforced when a claim is **approved**, not when it is submitted. The web form asks for the file when you submit, but a client calling the API can create the claim first and add the file after. This kept the existing submit API working.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 26 | 43 |
| Browser tests / front-end unit tests | none / none | 32 / 5 |
| Postman | original collection | 55 requests, 96 assertions, 0 failures (two runs) |
| Controls under 44 px | up to 38 | 0 (390, 768, 1024, 1440 px) |
| axe violations | 11 | 0 (the PDF preview frame itself is not scanned) |
| Employee list height on a phone | 6,159 px | 1,648 px |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour

- Claims of ₹500 or more need a receipt before approval; claims older than 90 days or above ₹5,00,000 are refused; repeats need confirming.
- Managers can now submit claims and use the claimant endpoints for their own.
- Existing tests and a few Postman steps that expected the old behaviour were updated.

## Not verified

- **MySQL.** The enum conversion and the receipt column (a large binary column) were only tested against H2.
- Receipts are stored in the database; a large organisation would use file or object storage.
- There is no virus scanning of uploaded files.
