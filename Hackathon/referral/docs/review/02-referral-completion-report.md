# Referral portal: completion report

Follows `01-referral-audit.md`. All ten questions were answered "use the proposed default".

## What was built

| Question | Result |
|---|---|
| Q1 notes | a message the referrer reads and a private note only recruiters receive; existing notes stay visible |
| Q2 history | every stage with who, when, message and private note |
| Q3 withdraw | the referrer, while unfinished |
| Q4 again | after a withdrawal the same record restarts; after a rejection, no |
| Q5 other jobs | shown to recruiters only |
| Q6 consent | required, stored with the time |
| Q7 openings | per job, default 1; the job closes when filled |
| Q8 rejection | needs a message to the referrer |
| Q9 resumes | PDF up to 5 MB, checked by content, as well as the link |
| Q10 photos | removed, with the files that listed them |

Also: the job is locked while referring, clear errors for long skill lists and punctuation-only phone numbers, configured time zone, `/api/health`, `X-Request-Id`, paging, search and counts in SQL, enums stored as text with a one-time upgrade.

## Measured results

| | Before | After |
|---|---|---|
| Backend tests | 28 | 44 |
| Browser tests / front-end unit tests | none / none | 30 / 4 |
| Postman | 49 requests, 78 assertions | 64 requests, 102 assertions, 0 failures (two runs) |
| Controls under 44 px | 75 referrals, 74 vacancies, 20 jobs | 0 (390, 768, 1024, 1440 px) |
| axe violations | up to 38 contrast failures on a page | 0 on every page and dialog tested, both themes |
| Referral list height on a phone | 10,267 px, unpaged | 2,454 px, 10 per page |
| Stock photos | 8 | 0 |
| Demo passwords in the production bundle | present | absent (tested) |

## Changed behaviour to know about

- Referring now requires `candidateConsent: true`; rejecting requires a message. Existing tests and Postman requests were updated.
- Jobs have openings (default 1). Existing jobs get 1, so selecting one person closes the job: raise the number first where more are wanted.
- The dashboard lists six stages (adds Withdrawn).

## Not verified

- **MySQL.** The enum conversion was only tested against H2; try it on a copy of your real database first.
- A job that on your database already has more selected referrals than openings stays published until its next selection, which will be refused until the openings are raised.
- Resumes are not virus-scanned. There is no tool to delete a candidate's personal data.
- Login throttling is in memory and the JWT is in `sessionStorage` (unchanged).
