# Project 02: Vehicle Service Booking ("AutoCare") — completion report

Covers Stages 6 and 7: Phases 0, 1 and 2 of `01-vehicle-service-audit.md`, approved together with the two behaviour changes (a late job keeps its bay; model years later than next year are refused).
Phase 3 (waits for the answers to Q1 to Q8) and Phase 4 are **not** started.

Date: 2026-12-07. Commits (local): `d5ce610` Phases 0 and 1 (backend), then the Phase 2 commit (front end).

---

## 1. Summary

| | Before | After |
|---|---|---|
| Lowering the bays with bookings far ahead | accepted (5 booked, 4 bays) | refused, naming the day |
| Editing a service | rewrote existing bookings (a 1-day booking became 4 days, new name) | bookings keep name, length and estimate |
| A job still in the workshop after its last day | freed its bay and counted as history | keeps its bay today, flagged "Running late", still upcoming |
| The garage's schedule | 89 bookings on one page, 17,476 px tall | opens on today; upcoming, history and all with paging; 20 at a time |
| Booking page days | 35 offered, 36 contrast failures | 60 offered, readable text, summary pinned on a phone |
| Bharat-series plates | refused | accepted |
| Model year 2099 | accepted | refused (later than next year) |
| Wrong guesses at the admin's password | locked the admin out | locks that username from that address only |
| Controls under 44 px | 4 to 47 per page | none on any page at four widths |
| Accessibility (axe, WCAG 2.2 AA) | contrast failures on every signed-in page | no violations, light and dark |
| Demo passwords in the production build | present | absent |
| Tests | 38 backend | 49 backend, 5 front-end unit, 30 browser |

## 2. Against the audit

| ID | Status | Note |
|---|---|---|
| B1 bays below booked | Done | checks every day booked, however far ahead |
| B2 edits rewrite bookings | Done | name stored on the booking (older rows are frozen at the next rename); length taken from the booking's own dates |
| B4 late job frees its bay | Done, as approved | holds today only; later days are not blocked because the finish is unknown |
| B5 no-shows | Partly | flagged "Not arrived" and counted on the dashboard; no state, no release. Needs Q2 |
| B9 Bharat plates, B10 model year, B12 60 days | Done | |
| B3, B6 to B8, B11, B13 | Waiting | Q1 to Q7 |
| S1 lockout, S2 demo logins, S3 reason in URL, S4 fonts | Done | `POST /bookings/{id}/cancel`; the old `DELETE` still works |
| S5 | Later | registration limit, cookie sign-in, migrations |
| P1, P2 | Done | schedule, own bookings and vehicle search in SQL with paging; the dashboard counts in SQL |
| P3 indexes | Not done | to check on MySQL |
| P4 health, request ids | Done | |
| U1 schedule | Done | |
| U2 booking page | Done | |
| U3 to U7 | Done | |
| T1, T2 | Done | one lint warning remains (`RequireRole`). No CI |

**API changes are additive:** `view`, `page`, `size`, `POST /bookings/{id}/cancel`, `/api/health`, and the response fields `late`, `missed`, `lateJobs`, `missedArrivals`. Behaviour changes, as approved: late jobs hold a bay, model years are limited, bays cannot go below any coming booking.

## 3. Verification

* **Backend:** `./mvnw test` on in-memory H2: **49 pass**.
* **Front end:** `npm test` **5 pass**; `npm run build` succeeds; `oxlint` 1 warning.
* **Browser (`npm run e2e`, Edge):** **30 pass**.
* **API:** the Postman collection, run locally with event reporting off: **71 requests, 112 assertions, 0 failures**.
* **Production build:** no demo usernames or passwords, no Google font hosts.
* **By eye:** `evidence/after-*.png`; no browser console errors.

**Not verified:** MySQL (the new nullable `service_name` column on an existing database, query plans), real devices, a screen reader.

## 4. Things to know

* Lowering the bays can leave a day with more vehicles than bays only when a late job is involved; the dashboard says "more vehicles than bays" then.
* The browser test sets the bays to 30 in its own in-memory database so seeded full days do not interfere. The demo data uses 5.
* **Deleted:** `public/banner/*.jpg` and `src/look.ts`. The front end is detached from `tools/apply_look.py`.

## 5. Decision: Phases 3 and 4 skipped

On 2026-12-07 the owner closed the project after Phases 0 to 2. Phase 3 (a limit per customer, no-shows, opening days and hours, bill limits, ownership of registration numbers, rescheduling, notifications) and Phase 4 (migrations, cookie sign-in, Docker and automated builds, registration rate limit) were **not** built. They are listed as known limitations in the README.

Still the owner's to do: check the new nullable `service_name` column on an existing MySQL database, and push.

## 6. If the work is picked up again

Start with Q1 (a limit per customer) and Q2 (what happens to a vehicle that does not arrive).
