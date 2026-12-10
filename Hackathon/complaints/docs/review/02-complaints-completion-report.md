# Customer Complaints: completion report

Follows `01-complaints-audit.md`. All nine questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 targets | first-reply and resolution targets by priority; overdue flagged, counted and filterable |
| Q2 customer controls | reply, withdraw while open, confirm or reopen within 7 days; closing early needs a reason |
| Q3 waiting state | `WAITING_ON_CUSTOMER` pauses the resolution clock; a reply resumes work |
| Q4 notes | replies the customer sees, and internal notes they never receive |
| Q5 triage | agents correct priority and category; recorded, and targets move with the priority |
| Q6 duplicates | the customer is shown their unfinished complaints in the same category; not blocked |
| Q7 reopening | old resolution and rating cleared (kept in the timeline); the new answer can be rated |
| Q8 colleague's complaint | resolving it needs a confirmation |
| Q9 photos | removed |

Also: configurable time zone, `/api/health`, `X-Request-Id`, paging, search and counts in SQL, and enums stored as text with a one-time upgrade.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 26 | 46 |
| Browser tests / front-end unit tests | none / none | 31 / 7 |
| Postman | original collection | 73 requests, 118 assertions, 0 failures (two runs) |
| Controls under 44 px | up to 70 on the queue | 0 (390, 768, 1024, 1440 px) |
| axe violations | 3 (queue, dark) | 0 on every page and dialog tested, both themes |
| Queue height on a phone | 3,505 px (unpaged) | 2,669 px (10 per page) |
| Stock photos | 6 | 0 |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- An agent can no longer close a just-resolved complaint without a reason. Two existing tests and one Postman request now give one.
- Resolving a complaint assigned to someone else needs a confirmation.

## Found and fixed while testing

- The priority, category and assignee dropdowns sent the previous value (it was read after the control had reset). A browser test caught it.
- After signing out on a complaint page, an agent signing in next was sent back to that page.

## Not verified

- **MySQL.** The enum conversion was only tested against H2; try it on a copy of your real database first.
- Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
