# Project 08: Hotel Room Booking ("Grand Stay") — completion report

Covers Stages 6 and 7: Phases 0, 1 and 2 of `01-hotel-booking-audit.md`, approved together with refusing a guest's second room for the same nights.
Phase 3 (waits for the answers to Q1 to Q9) and Phase 4 are **not** started.

Date: 2026-12-08. Commits (local): `9c0aa56` Phases 0 and 1 (backend), then the Phase 2 commit (front end).

---

## 1. Summary

| | Before | After |
|---|---|---|
| Confirming a request | silently cancelled rival requests; the queue never said they existed | each pending request lists who else asked for the same room and nights, and any confirmed stay in the way; a blocked request cannot be confirmed |
| A second room for the same nights | accepted (the README said it was refused) | refused, naming the booking in the way; back-to-back stays are fine |
| Lowering a room's capacity or changing its type under a coming stay | accepted | refused, naming the booking |
| "Revenue this month" | confirmed stays checking in this month, including stays still to come | "Booked this month" (same figure, honest name) and "Completed this month" beside it |
| The queue, a guest's list, the calendar, the dashboard | every booking loaded and filtered in memory (495 rows, 238 KB) | filtered, paged and counted in SQL, 20 at a time |
| Controls under 44 px | 4 to 30 per page | none on any page at four widths |
| Calendar | names cut to one letter, a sideways-scrolling box the keyboard could not reach | month grid with a keyboard-reachable scroll region and a full list of stays under it (a list only on a phone) |
| Accessibility (axe, WCAG 2.2 AA) | contrast and scroll-region failures | no violations, light and dark |
| Wrong guesses at the admin's password | locked the admin out | locks that username from that address only |
| Demo passwords in the production build | present | absent |
| Tests | 33 backend | 46 backend, 7 front-end unit, 30 browser |

## 2. Against the audit

| ID | Status | Note |
|---|---|---|
| B1, U1 confirming blind | Done | `rivals` and `conflictsWith` on the hotel's pending rows; the released guest's reason now says to search again. How to choose between guests needs Q1 |
| B2 second room | Done, as approved | enforced as the README says |
| B3 capacity and type | Done | |
| B4 limits on requests and how far ahead | Waiting | Q3 |
| B5 pending never expires, B6 cancellation policy, B9, B10 | Waiting | Q4, Q5, Q7, Q8, Q9 |
| B7 revenue wording | Done | `bookedThisMonth`, `completedThisMonth`; `revenueThisMonth` keeps its value |
| B8 time zone | Done | `APP_TIMEZONE`, default `Asia/Kolkata` |
| S1 lockout, S2 demo logins, S3 fonts | Done | |
| S4 | Later | registration limit, cookie sign-in, migrations |
| S5 cancel reason in the URL | Done | `POST /bookings/{id}/cancel`; the old `DELETE` still works |
| P1 unbounded lists | Done | optional `page`/`size`; without them the API answers as before |
| P2 indexes | Done in code | on bookings by room, status and date, by guest, and by status; to check on MySQL |
| P3 health, request ids | Done | |
| U1 to U6 | Done | |
| T1, T2 | Done | one lint warning remains (`RequireRole`). No CI |

**API changes are additive:** `page`, `size`, `scope`, `POST /bookings/{id}/cancel`, `/api/health`, and the response fields `rivals`, `conflictsWith`, `bookedThisMonth`, `completedThisMonth`. Behaviour changes, as approved: a guest cannot hold a second room on overlapping nights; a room's capacity and type are protected while a stay needs them. One older test, which booked the same guest into two rooms on the same nights, now books the second room for the following nights.

## 3. Verification

* **Backend:** `./mvnw test` on in-memory H2: **46 pass**.
* **Front end:** `npm test` **7 pass**; `npm run build` succeeds; `oxlint` 1 warning.
* **Browser (`npm run e2e`, Edge):** **30 pass**.
* **API:** the Postman collection, run locally with event reporting off, twice in a row: **51 requests, 85 assertions, 0 failures**.
* **Production build:** no demo usernames or passwords, no Google font hosts.
* **By eye:** `evidence/after-*.png`; no browser console errors.

**Not verified:** MySQL (new indexes, query plans), real devices, a screen reader.

## 4. Things to know

* The date fields on the search page accept any date; the server decides what is allowed (not in the past, at most 30 nights).
* "Waiting" and "Pending" are the same status: the hotel's screens say "Waiting", the guest's say "Waiting for the hotel to confirm".
* **Deleted:** `public/banner/*.jpg` and `src/look.ts`. The front end is detached from `tools/apply_look.py`.

## 5. Decision: Phases 3 and 4 skipped

On 2026-12-08 the owner closed the project after Phases 0 to 2. Phase 3 (how the hotel chooses between requests, limits on requests and how far ahead, lapsing requests, a cancellation policy, pricing rules, notifications) and Phase 4 (migrations, cookie sign-in, Docker and automated builds, registration rate limit) were **not** built. They are listed as known limitations in the README.

Still the owner's to do: check the new indexes on an existing MySQL database, and push.

## 6. If the work is picked up again

Start with Q1 (how the hotel chooses between two requests for one room) and Q5 (the cancellation policy).
