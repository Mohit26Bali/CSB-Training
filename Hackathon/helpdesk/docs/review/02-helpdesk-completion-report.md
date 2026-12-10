# Help Desk: completion report

Follows `01-helpdesk-audit.md`. All ten questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 employee controls | cancel while open; confirm or reopen (5 days) when resolved; a comment does not reopen, and the page says so; closing early needs a reason |
| Q2 reopening | new deadline from the reopen time; old resolution cleared and kept in history |
| Q3 waiting | `WAITING_ON_EMPLOYEE` pauses the clock; a reply resumes work |
| Q4 triage | agents correct priority and category; recorded, and the deadline moves |
| Q5 history | every change and note, with who and when |
| Q6 duplicates | unfinished tickets in the same category are shown before raising; not blocked |
| Q7 attachments | PNG, JPEG, PDF or text, 5 MB, three per ticket, checked by content |
| Q8 business hours | critical around the clock; the rest Monday to Friday, 09:00 to 18:00 |
| Q9 colleague's ticket | resolving it needs a confirmation |
| Q10 photos | removed, with the files that listed them |

Also: configured time zone, `/api/health`, `X-Request-Id`, paging, search and counts in SQL, enums stored as text with a one-time upgrade.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 28 | 48 |
| Browser tests / front-end unit tests | none / none | 32 / 5 |
| Postman | 55 requests, 88 assertions | 75 requests, 124 assertions, 0 failures (two runs) |
| Controls under 44 px | 75 queue, 10 list, 9 ticket | 0 (390, 768, 1024, 1440 px) |
| axe violations | 3 (ticket page, light) | 0 on every page and dialog tested, both themes |
| Queue height | 3,332 px on a tablet, unpaged | 2,590 px on a phone, 10 per page |
| Stock photos | 6 | 0 |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- An agent can no longer close a just-resolved ticket without a reason. The Postman "Close it" request now gives one.
- Resolving a ticket assigned to someone else needs a confirmation.
- High, medium and low deadlines now count working hours only, so overdue figures differ from before. Existing backend tests run with this switched off.
- Uploaded files are renamed to match their detected type (`error.log` is saved as `error.txt`).

## Found and fixed while testing

- A refused upload showed its message but did not announce it to screen readers. A browser test caught it.

## Not verified

- **MySQL.** The enum conversion was only tested against H2; try it on a copy of your real database first.
- Attached files are not virus-scanned.
- Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
