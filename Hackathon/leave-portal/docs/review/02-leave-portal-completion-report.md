# Project 12: Leave Portal — completion report

Covers Stages 6 and 7: Phases 0, 1 and 2 of `01-leave-portal-audit.md`, approved with the year limit.
Phase 3 (waits for the answers to Q1 to Q11) and Phase 4 are **not** started.

Date: 2026-12-02. Commits (local): `eba03ce` Phases 0 and 1 (backend), then the Phase 2 commit (front end).

---

## 1. Summary

| | Before | After |
|---|---|---|
| Balance when planning next year | this year's figure | the figure of the chosen dates' year |
| Leave in 2000 or 2099 | accepted | refused: last year to next year only |
| What a manager sees before approving | name, dates, reason | also the days left, days left after, and who else is away |
| Approving many requests | one at a time | select several and approve |
| Wrong password guesses by a stranger | locked the real user out | locks that username from that address only |
| Request form after a click outside it | closed, text lost | stays open |
| Calendar on a phone | about 3 of 7 days, sideways scroll | a list of the days someone is away |
| Controls under 44 px | 6 to 18 per page | none on any page at four widths |
| Accessibility (axe, WCAG 2.2 AA) | contrast and keyboard failures on the calendar | no violations, light and dark |
| Demo passwords in the production build | present | absent |
| Tests | 39 backend | 52 backend, 10 front-end unit, 29 browser |

## 2. Against the audit

| ID | Status | Note |
|---|---|---|
| B1, U2 balance of the wrong year | Done | request dialog and a year switch on My leave |
| B2 any year accepted | Partly | limited to last year to next year, as approved. Exact rules per type need Q1. Existing rows are untouched |
| B10 cancellation not recorded | Done | `cancelledBy`, `cancelledAt`; older cancellations have neither |
| B3 to B9, B11, B12 | Waiting or later | Q2 to Q9 |
| S1 lockout | Done | |
| S2 demo logins in production | Done | |
| S5 fonts | Done | bundled |
| S3, S4, S6, S7 | Waiting or Phase 4 | |
| P1 unbounded lists | Done | optional `page`/`size`; filtered in the database |
| P4 health and request ids | Done | |
| P2, P3, P5 | Not done | P3 to check on MySQL |
| U1 manager context | Done | informs only; nothing is blocked (Q11) |
| U3 to U6, U8, U9 | Done | |
| U7 phone height | Partly | banner and tall cards removed, balances are 2 by 2; the first request still starts just below the first screen on a 390 x 844 phone |
| T1 tests | Done | no CI |
| T2 lint | Done | one warning remains (`RequireRole`) |

**API changes are additive:** `page`/`size`, `/api/manager/leave/summary`, `/api/health`, and the response fields `decidedByName`,
`cancelledBy`, `cancelledAt` and `review`. The one behaviour change is the approved year limit.

## 3. Verification

* **Backend:** `./mvnw test` on in-memory H2: **52 pass**.
* **Front end:** `npm test` **10 pass**; `npm run build` succeeds; `oxlint` 1 warning.
* **Browser (`npm run e2e`, Edge):** **29 pass**.
* **API:** the Postman collection, run locally with event reporting off: **38 requests, 63 assertions, 0 failures**.
* **Production build:** no demo usernames or passwords, no Google font hosts.
* **By eye:** `evidence/after-*.png` beside the earlier `current-*.png`; no browser console errors.

**Not verified:** MySQL (the two new nullable columns on an existing database, query plans), real devices, a screen reader.

## 4. Things to know

* "Days left" on a pending request counts **approved** leave only. Other pending requests from the same person are not subtracted there; the employee's own screen does subtract them, and approval is still refused if the balance does not cover it.
* Selecting several requests approves them one by one. Requests selected together are not compared with each other for "who else is away".
* **Deleted:** `public/banner/*.jpg` and `src/look.ts`. The front end is detached from `tools/apply_look.py`.

## 5. Decision: Phases 3 and 4 skipped

On 2026-12-02 the owner closed the project after Phases 0 to 2. Phase 3 (accounts and an HR role, per-type date rules, holidays,
allowances, teams and approvers, unanswered requests, shortening leave, notifications, privacy of reasons) and Phase 4 (migrations,
cookie sign-in, Docker and automated builds, registration rate limit) were **not** built. They are listed as known limitations in the README.

Still the owner's to do: check the two new columns (`cancelled_by`, `cancelled_at`) on an existing MySQL database, and push.

## 6. If the work is picked up again

Start with who may create accounts (Q2) and whether there are teams with named approvers (Q6); most other answers depend on those two.
