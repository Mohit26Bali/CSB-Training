# Project 16: Library Book Reservation and Issue ("Library Desk") — completion report

Covers Stages 6 and 7: Phases 0, 1 and 2 of `01-library-audit.md`, approved together with the two stricter rules (ISBN check digit, publication year no later than next year) and a **warning only** for issuing to a member with an overdue book.
Phase 3 (waits for the answers to Q1 to Q10) and Phase 4 are **not** started.

Date: 2026-12-08. Commits (local): `32d7dc2` Phases 0 and 1 (backend), then the Phase 2 commit (front end).

---

## 1. Summary

| | Before | After |
|---|---|---|
| A reservation nobody collects | held a copy for ever; the librarian's cancel got `403` | the desk cancels it, with a reason the member sees; each shows how long it has waited |
| Issuing to a member with an overdue book | no sign | a visible warning on the reservation (not blocked, as approved) |
| "Fines collected" | the sum of fines charged, called collected; "fine paid" on the member's screen | "Fines charged", with a note that payment is not tracked |
| Categories "fiction" and "Fiction " | two categories | one |
| ISBN with a wrong check digit, publication year 2099 | accepted | refused |
| A search for `--` | returned every book | returns nothing |
| Catalogue, loans, dashboard | all rows loaded and filtered in memory | filtered and paged in SQL, 20 at a time; the dashboard counts in SQL |
| The catalogue on a phone | 8,007 px tall, 48 small controls | compact rows, a category menu and a switch, 20 at a time |
| Controls under 44 px | 5 to 48 per page | none on any page at four widths |
| Accessibility (axe, WCAG 2.2 AA) | contrast failures on the librarian's list | no violations, light and dark |
| Wrong guesses at the librarian's password | locked the librarian out | locks that username from that address only |
| Demo passwords in the production build | present | absent |
| Tests | 31 backend | 47 backend, 6 front-end unit, 31 browser |

## 2. Against the audit

| ID | Status | Note |
|---|---|---|
| B1 stale reservations | Partly | the desk can release them and sees the waiting time. No automatic expiry: needs Q1 |
| B2 issuing to an overdue member | Done, as approved | a warning only; blocking needs Q2 |
| B3 "Fines collected" | Done (wording) | payment tracking needs Q3 |
| B4 uncapped fine | Waiting | Q3 |
| B5 to B8, B13 | Waiting | Q4 to Q7, Q10 |
| B9 categories, B10 ISBN and year, B11 search | Done | the ISBN and year rules apply to books added or edited from now; existing rows are untouched |
| B12 time zone | Done | `APP_TIMEZONE`, default `Asia/Kolkata` |
| S1 lockout, S2 demo logins, S3 fonts | Done | |
| S4 anyone can register | Waiting | Q9 |
| P1 unbounded lists | Done | optional `page`/`size`; without them the API answers as before |
| P2 indexes | Done in code | on loans by book, member and status; to check on MySQL |
| P3 health, request ids | Done | |
| U1 catalogue, U2 books, U3 loans | Done | |
| U4 to U6 | Done | |
| T1, T2 | Done | one lint warning remains (`RequireRole`). No CI |

**API changes are additive:** `page`, `size`, `scope`, `overdueOnly`, `oldestFirst`, `PUT /librarian/loans/{id}/cancel`, `/api/health`, and the response fields `daysWaiting`, `memberHasOverdue`, `cancelledBy`, `cancelledAt`, `cancelReason`, `finesCharged`, `oldestWaiting`. Behaviour changes, as approved: stricter ISBN and year checks; categories matched ignoring case.

## 3. Verification

* **Backend:** `./mvnw test` on in-memory H2: **47 pass**. Two ISBNs in the older tests had a wrong check digit and were corrected; nothing else in them changed.
* **Front end:** `npm test` **6 pass**; `npm run build` succeeds; `oxlint` 1 warning.
* **Browser (`npm run e2e`, Edge):** **31 pass**.
* **API:** the Postman collection, run locally with event reporting off, three times in a row: **49 requests, 74 assertions, 0 failures**. The collection invented ISBNs without a check digit, so its generator was changed to add one.
* **Production build:** no demo usernames or passwords, no Google font hosts.
* **By eye:** `evidence/after-*.png`; no browser console errors.

**Not verified:** MySQL (the new nullable cancellation columns on an existing database, query plans), real devices, a screen reader.

## 4. Things to know

* "Waiting" counts whole calendar days from the day of the reservation, in the library's time zone.
* **Deleted:** `public/banner/*.jpg` and `src/look.ts`. The front end is detached from `tools/apply_look.py`.

## 5. Decision: Phases 3 and 4 skipped

On 2026-12-08 the owner closed the project after Phases 0 to 2. Phase 3 (reservation expiry, blocking issue to overdue members, fine payment and a cap, renewals, a waiting list, lost books, withdrawing books, loan rules by member kind, enrolled members only, notifications) and Phase 4 (migrations, cookie sign-in, Docker and automated builds, registration rate limit) were **not** built. They are listed as known limitations in the README.

Still the owner's to do: check the new nullable cancellation columns (`cancelled_by`, `cancelled_at`, `cancel_reason`) on an existing MySQL database, and push.

## 6. If the work is picked up again

Start with Q1 (how long a reservation may wait) and Q3 (are fines paid at the desk, and is there a cap).
