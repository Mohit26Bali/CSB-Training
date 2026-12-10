# Course Enrollment: completion report

Follows `01-enrollment-audit.md`. All ten questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 dates | optional start date and last day to ask |
| Q2 waiting list | a full course queues requests in order; a freed seat moves the first to pending |
| Q3 giving up seats | employees withdraw (approved seats only before the start); admins remove with a reason |
| Q4 rejections | a reason is required and shown; the employee may ask again |
| Q5 cancellations | kept, with a history of every step |
| Q6 closing a course | pending and waiting requests are cancelled with the reason |
| Q7 completion | completed or absent, once the course has started |
| Q8 admin tools | direct enrollment (by username) and a roster per course |
| Q9 photos | banners and sign-in photos removed; course pictures kept |
| Q10 ports | 8120 and 5120 |

Also: configurable time zone, `/api/health`, `X-Request-Id`, SQL logging off, paging and search in SQL, enums stored as text with a one-time upgrade.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 21 | 37 |
| Browser tests / front-end unit tests | none / none | 32 / 5 |
| Postman | original collection | 55 requests, 91 assertions, 0 failures (two runs) |
| Controls under 44 px | up to 59 | 0 (390, 768, 1024, 1440 px) |
| axe violations | 0 | 0 |
| Catalogue height on a phone | 6,677 px | 3,892 px (9 per page) |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- Asking for a full course now joins a waiting list instead of being refused.
- An approved seat can be given up before the course starts.
- Rejecting needs a reason; cancelled requests are kept.
- The app runs on 8120 and 5120.
- Existing tests and three Postman steps that expected the old behaviour were updated.

## Not verified

- **MySQL.** The enum conversion was only tested against H2.
- Direct enrollment takes a username; there is no employee picker.
- Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
