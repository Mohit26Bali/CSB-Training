# Warranty claims: completion report

Follows `01-warranty-audit.md`. All ten questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 proof of purchase | receipt upload; no approval without it |
| Q2 wrong dates | agents correct date and months with a note |
| Q3 products | customers edit or remove unclaimed ones; agents free a serial number |
| Q4 withdraw | while pending or waiting for information |
| Q5 questions | `NEEDS_INFO` and messages on open claims |
| Q6 filing again | allowed; agents see the other claims for the product |
| Q7 priority | agents can change it; recorded |
| Q8 completion | outcome and note required |
| Q9 history | every step; customers see names, not sign-in names |
| Q10 photos | all removed; categories have drawn icons |

Also: configured time zone, `/api/health`, `X-Request-Id`, paging, search and counts in SQL, enums stored as text with a one-time upgrade.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 32 | 45 |
| Browser tests / front-end unit tests | none / none | 30 / 5 |
| Postman | 49 requests, 80 assertions | 67 requests, 112 assertions, 0 failures (two runs) |
| Controls under 44 px | 17 queue, 12 products, 10 claims | 0 (390, 768, 1024, 1440 px) |
| axe violations | contrast failures: 5 queue, 2 products, 1 dark | 0 on every page and dialog tested, both themes |
| Stock photos | 13 | 0 |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- **Claims already pending cannot be approved until their product has a receipt.** The customer uploads it from "My products".
- Completing a claim now needs an outcome and a note.
- Serial numbers need at least 3 letters or digits.
- The status counts list seven statuses instead of five. Existing tests and the Postman collection were updated for these rules.

## Found and fixed while testing

- The receipt preview had no Close button. The same was true of the Referral resume preview, which is fixed in its own commit.
- Completing a claim that was not in repair reported a form error instead of the wrong stage (found by Postman).

## Not verified

- **MySQL.** The enum conversion was only tested against H2; try it on a copy of your real database first.
- Who started or finished repairs before this change was never stored, so their history says "Service centre".
- Receipts are not virus-scanned. Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
