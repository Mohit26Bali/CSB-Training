# Procurement: completion report

Follows `01-procurement-audit.md`. All ten questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 withdraw | while pending; no editing |
| Q2 cancel | managers cancel approved or ordered requests with a reason; the budget gets the money back |
| Q3 price paid | optional when ordering; used by the budget; a higher price must fit |
| Q4 limits | totals above one month's budget and fractional quantities are refused |
| Q5 history | every step with who, when and note |
| Q6 receipt | the requester or a manager marks it delivered |
| Q7 raise again | opens a filled-in copy |
| Q8 duplicates | unfinished requests in the category are shown; not blocked |
| Q9 time zone | configured, default `Asia/Kolkata` |
| Q10 photos | removed, with the files that listed them |

Also: `/api/health`, `X-Request-Id`, paging, search and totals in SQL, enums stored as text with a one-time upgrade.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 27 | 42 |
| Browser tests / front-end unit tests | none / none | 30 / 5 |
| Postman | 40 requests, 66 assertions | 59 requests, 96 assertions, 0 failures |
| Controls under 44 px | 58 review, 12 list, 5 dashboard | 0 (390, 768, 1024, 1440 px) |
| axe violations | contrast failures on review, dashboard, list, dark | 0 on every page and dialog tested, both themes |
| Review list height on a phone | 8,678 px, unpaged | 3,174 px, 10 per page |
| Stock photos | 6 | 0 |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- A request whose total is above the monthly budget is now refused when submitted. The Postman budget steps were changed to match.
- Fractional quantities are refused instead of being cut.
- The dashboard and summaries list seven statuses instead of five (two existing tests and one Postman check updated).

## Not verified

- **MySQL.** The enum conversion was only tested against H2; try it on a copy of your real database first.
- For requests made before this change, the history says "Procurement" for ordering and delivery, because who did them was never stored.
- Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
