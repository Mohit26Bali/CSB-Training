# Asset Allocation (KitTrack): completion report

Follows `01-asset-allocation-audit.md`. All seven questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 lost and stolen | `LOST` status; the holder's assignment ends as lost; "found" brings it back; a lost asset can be retired |
| Q2 direct check-in | an admin checks in with or without a return request; history marks which |
| Q3 mistakes and moves | cancel (24 h window), change due date, transfer in one step, employee withdraws a request |
| Q4 poor condition | assigning needs a confirmation; check-in offers "send to repair" |
| Q5 change log | every change is recorded with who and when; edits list old and new values; older assets get a log rebuilt from their assignments |
| Q6 leavers | mark someone as left, see what they still hold, ask for it all back (nothing automatic) |
| Q7 photos | removed; drawn category icons |

Also: a configurable time zone, `/api/health`, `X-Request-Id`, a longest-loan limit, paging, search and sorting in SQL, and enums stored as text with a one-time upgrade for existing MySQL databases.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 32 | 52 |
| Browser tests / front-end unit tests | none / none | 34 / 9 |
| Postman | 62 requests | 85 requests, 136 assertions, 0 failures (three runs) |
| axe violations | 15 nodes light, 3 dark | 0 on every page, drawer and dialog, both themes |
| Controls under 44 px | up to 343 | 0 (390, 768, 1024, 1440 px) |
| Register height on a phone | 20,101 px | 2,557 px (10 per page) |
| Sideways scroll | dashboard at 1440 px | none |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- An admin can now check an asset in without a return request. One Postman request and one test that expected a refusal were updated.
- Assigning a POOR asset now needs `allowPoor`.
- The Postman run now checks the walkthrough laptop back in at the end; before, each run left one more asset with `diya.patel`, so repeated runs would eventually hit the five-asset limit.

## Found while testing

- Several buttons had accessible names that did not contain their visible text (a voice-control problem); renamed.

## Not verified

- **MySQL.** The enum conversion was only tested against H2; try it on a copy of your real database first.
- Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
