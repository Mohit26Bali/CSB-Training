# Project 20: Appointment Booking ("Slotwise") — completion report

Covers Stages 6 and 7: the roadmap phases approved in `01-appointment-booking-audit.md` that do not depend on business answers (Phases 0, 1 and 2).
Phase 3 (waits for the answers to Q1 to Q11) and Phase 4 (quality extras) are **not** started.

Date: 2026-12-02. Commits (local): `5830fea` Phase 0, `3c58a76` Phase 1, then the Phase 2 commit.

---

## 1. Summary

| | Before | After |
|---|---|---|
| Credentials | default database password, default JWT key, demo accounts seeded by default | none; the app refuses to start without them and names what is missing |
| Same customer booking the same time twice | "This slot has just been taken" | their own appointment back (`200`) |
| Five wrong guesses at a provider's password | locked the provider out | locks that username from that address only |
| Provider's appointments | every row ever made, filtered in memory | filtered and paged in SQL, 20 at a time |
| Answering many requests | one at a time | select several and confirm |
| Provider appointments page | 129 controls under 44 px, 153 contrast failures | none of either |
| Provider dashboard on a phone | scrolled sideways by 92 px | no sideways scroll |
| Booking page | structural accessibility errors in the day picker | axe (WCAG 2.2 AA): no violations |
| Tests | 34 backend | 58 backend, 8 front-end unit, 29 browser |

---

## 2. What was done, against the audit

| ID | Status | What changed |
|---|---|---|
| S1 to S3 defaults and demo seed | Done | required settings, `dev` profile, seed off by default; demo passwords absent from production bundles |
| S4 lockout by username | Done | per username and address, plus per address overall |
| S5 open registration | Not done | needs a decision on verification |
| S6, S7 token storage, migrations | Later | Phase 4 |
| S8 reason in the URL | Done | `POST /api/appointments/{id}/cancel`; the old `DELETE` still works |
| S9 Google Fonts | Done | self-hosted fonts |
| S10 booking note may be health data | Waiting | Q9 |
| B1 retry gets the wrong answer | Done | tested with five parallel requests |
| B9 time | Partly | "now" is read in the practice's zone; slot times stay wall-clock times, so several zones are still unsupported (Q11) |
| B2 to B8, B10 to B12 | Waiting | Q1 to Q8, Q10 |
| P1 unbounded lists | Done | optional `page`/`size`; without them the API answers as before. The dashboard counts in SQL |
| P2, P5 | Not done | fine at the current size |
| P3 indexes | Done in code | to verify on MySQL |
| P4 health and request ids | Done | |
| U1 provider work queue | Done | requests first, 44 px actions, multi-select confirm, filters, "Show more" |
| U2 phone dashboard and navigation | Done | side rail on a laptop, link row on a tablet, menu on a phone |
| U3 day picker | Done | toggle buttons in a list |
| U4 cluttered slots | Done | only bookable times are buttons, with a count of the taken ones, and each shows its length |
| U5 dialogs | Done | focus trap, scroll lock, forms do not close on a stray click |
| U6 tap targets, U7 banners | Done | |
| U8 dark mode, fonts, lint | Done | semantic tokens; one lint warning remains (`RequireRole`, fast refresh) |
| T1, T2 | Done | in version control; unit and browser tests. No CI (T3, Later) |

### Where this differs from the proposal
* **Booking stays a dialog**, not a separate confirmation page. It no longer closes on a stray click, so the note is not lost.
* **The week calendar has no time axis.** Each day is a list of times; state is shown by colour and in words.
* **Accent moved from violet to a calm teal**, as the audit suggested. The name Slotwise is kept, and the starter favicon was replaced with the app's mark.

---

## 3. Verification

* **Backend:** `./mvnw test` on in-memory H2: **58 tests pass**.
* **Front end:** `tsc -b` clean, `npm test` **8 pass**, `oxlint` 1 warning, `npm run build` succeeds.
* **Browser (`npm run e2e`, Edge):** **29 pass**: customer (3), provider (5), layout at 390, 768, 1024 and 1440 px (12), axe WCAG 2.2 AA in light and dark (6), dialogs, skip link and phone menu (3).
* **API:** the Postman collection run with the Postman CLI against the finished backend: **69 requests, 107 assertions, 0 failures** (event reporting off; nothing was uploaded).
* **Production build:** no demo usernames or passwords, no Google font hosts.
* **By eye:** screenshots in `evidence/after-*.png`, next to the earlier `current-*.png`; no browser console errors while taking them.

Found by the browser tests and fixed during this phase: slot buttons whose spoken name did not match their visible text (booking page and calendar).

### Not verified
* **MySQL:** every run used H2. Check the new indexes (`SHOW INDEX FROM appointments`, `slots`) on an existing database.
* Real touch devices and a screen reader.

---

## 4. Defaults to confirm

* **Practice time zone** `Asia/Kolkata` (`APP_TIMEZONE`).
* **Cancellation notice** of 2 hours. The front end repeats the number (`config.ts`, `cancelNoticeHours`) to show the deadline; the server decides. Change both together.

## 5. Things to know

* **Breaking by design:** outside the `dev` profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`; demo accounts exist only with the `dev` profile or `SEED_DEMO_DATA=true`.
* **Deleted:** `public/banner/*.jpg` and `src/look.ts`. Two of the three login photos are now unused.
* **Detached from the look generator** (`tools/apply_look.py`); running it would undo the redesign.
* **Known limitation:** on the provider calendar, a time earlier today still reads "Open". The server refuses to book it. Fixing it properly means the server marking past slots.

## 6. What Phase 3 needs

Answer Q2 (how many live appointments one customer may hold) and Q3 (what happens to an unanswered request) first: until then one account can still fill a provider's calendar, and ignored requests block times. The other questions are in section 4 of the audit.
