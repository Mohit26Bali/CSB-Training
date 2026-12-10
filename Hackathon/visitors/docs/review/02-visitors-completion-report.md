# Visitor management: completion report

Follows `01-visitors-audit.md`. All ten questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 walk-ins | security registers them for a named host and checks them in; marked as walk-in |
| Q2 forgotten check-outs | flagged at the top of the gate; closed with a note; nothing closes by itself |
| Q3 refusing | with a reason the host can see |
| Q4 undo | within 10 minutes |
| Q5 history | every change with who and when |
| Q6 arrivals | a banner and links for the host inside the app |
| Q7 identification | optional kind and last 4 characters; not shown to the host |
| Q8 booking | up to 90 days ahead |
| Q9 duplicates | whole numbers compared; 10 digits match with or without +91 |
| Q10 photos | removed, with the files that listed them |

Also: configured time zone, `/api/health`, `X-Request-Id`, paging, search and counts in SQL, enums stored as text with a one-time upgrade.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 29 | 43 |
| Browser tests / front-end unit tests | none / none | 30 / 5 |
| Postman | 42 requests, 65 assertions | 55 requests, 89 assertions, 0 failures (two runs) |
| Controls under 44 px | 24 invitations, 21 gate, 4 reports | 0 (390, 768, 1024, 1440 px) |
| axe violations | 0 | 0, both themes |
| Gate page height on a phone | 3,315 px, unpaged | about 3,240 px, but limited to 10 visitors a page, so it no longer grows with the list |
| Stock photos | 6 | 0 |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- Visits more than 90 days ahead are refused.
- A search only looks inside phone numbers when what is typed looks like a number. Before, "Walker 12" also matched every phone containing 12.
- The duplicate rule compares whole numbers, so some invitations that were refused before are now accepted.

## Found and fixed while testing

- The search problem above (found by the browser tests).
- The form took "today" from the UTC date, so before 05:30 in India it offered yesterday. It now uses the local date.

## Not verified

- **MySQL.** The enum conversion was only tested against H2; try it on a copy of your real database first.
- When invitations made before this change were cancelled was never stored, so their history has no cancellation line.
- Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
