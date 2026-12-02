# Project 02: Vehicle Service Booking ("AutoCare") — audit and redesign proposal

Status: **Stages 1 to 4 complete. Waiting for approval (Stage 5). No source code was changed during this audit.**
Reviewed: 2026-12-02. Folder: `Hackathon/vehicle-service`. Source case: use case 2 (`docs/USECASE.md`).

Legend: **Confirmed** = reproduced on the running app, measured, or read directly in the code (said which). **Question** = needs a
business decision; no rule has been invented. Priorities: Critical, High, Medium, Low.

---

## 1. Summary

The core is sound: the four rules of the use case are enforced, and bookings take a row lock so the last bay cannot be taken twice. The
safety defaults (signing key, database credentials, demo data) were fixed in commit `6ac534a`.

In order of importance:

1. **The garage can lower its bays below what is already booked (High).** Reproduced: a day with 5 bookings accepted 4 bays.
2. **Editing a service rewrites bookings already made (High).** Reproduced: a one-day booking now says 4 days and carries the new name.
3. **The schedule is one very long page (High):** all 89 bookings at once, 17,000 px tall on a laptop, with 69 small controls and 39 contrast failures.
4. **One new account can fill every bay (High, needs an answer).**
5. **A late job does not hold its bay (Medium),** and a booking that never arrives stays "Booked" for ever.
6. **A stranger can lock the service admin out (Medium).** There is only one admin in the demo data.

Nothing needs a rewrite.

---

## 2. What the project is

**Purpose:** owners register vehicles and book a service; the garage works through the schedule: booked, in service, completed.
**Roles:** `CUSTOMER`, `SERVICE_ADMIN`.
**Stack:** Spring Boot 4, Java 17, JPA, MySQL (H2 in tests), JWT; React, TypeScript, Vite, Tailwind, TanStack Query. Ports 8102 and 5102.
**Data:** users, vehicles (unique number), service types, bookings (start and end date, status, estimate, final cost, who did what), one service-center row holding the number of bays.
**Screens:** customer: My services, Book a service, My vehicles. Admin: Dashboard, Schedule, Vehicles, Services.

### Rules confirmed in `GarageService`
Number unique, upper-cased, spaces and dashes ignored; date today to 90 days ahead; no overlapping bookings for a vehicle; no booking on
a full day; only the owner books and cancels, only while booked; only the admin changes status, and cannot start before the service day;
the admin must give a reason to cancel; a vehicle with bookings cannot be removed; a switched-off service cannot be booked.

---

## 3. Findings

### 3.1 Business logic

| ID | Priority | Finding |
|---|---|---|
| B1 | **High** [Confirmed live] | **Bays can drop below what is booked.** The check looks only 60 days ahead, but bookings open 90 days ahead. With 5 vehicles booked on day 75, lowering the bays to 4 returned `200`; that day then read "5 booked, 4 bays". The README says this cannot happen. |
| B2 | **High** [Confirmed live] | **Past agreements change when a service is edited.** After renaming a service and changing it from 1 to 4 days, an existing booking kept its dates but reported `days: 4` and the new name. Completed history is rewritten the same way. The estimate is stored and stays correct. |
| B3 | **High** [Confirmed live; Q1] | **No limit per customer.** A brand-new account added vehicles with made-up numbers and filled all 5 bays on a day. |
| B4 | Medium [Confirmed in code] | **Overrunning work frees its bay.** Availability counts only the planned dates, so a vehicle still in service after its end date occupies no bay and can be booked again. |
| B5 | Medium [Confirmed in code; Q2] | **No-shows stay "Booked".** There is no no-show state; a booking whose day has passed can still be started months later or cancelled by the customer. |
| B6 | Medium [Confirmed live; Q3] | **No opening days or hours:** Sundays can be booked, and today can be booked at any hour. |
| B7 | Medium [Confirmed live; Q4] | **The final bill is unconstrained:** 5,00,000 was accepted on an estimate of 2,800, with no customer approval. |
| B8 | Medium [Confirmed live; Q5] | **Whoever registers a number first owns it.** The real owner is then refused, a vehicle with bookings cannot be removed, and nothing can be edited or transferred. |
| B9 | Low [Confirmed live] | Newer **Bharat-series** plates (22BH1234AA) are refused. |
| B10 | Low [Confirmed live] | A model year of **2099** is accepted. |
| B11 | Medium [Confirmed absent; Q6] | **No reschedule:** a customer cancels and books again, and may lose the day. |
| B12 | Low [Confirmed in code] | The booking page offers 35 days; the server accepts 90, so later days cannot be chosen on screen. |
| B13 | Low [Confirmed absent; Q7] | No notification when a vehicle is ready or a booking is cancelled. |

### 3.2 Security

| ID | Priority | Finding |
|---|---|---|
| S1 | Medium [Confirmed live] | Lockout by username only: five wrong guesses locked the admin out for 15 minutes, correct password included. |
| S2 | Medium [Confirmed] | The production build contains the demo usernames and passwords and buttons that fill them in. |
| S3 | Low [Confirmed in code] | The customer's cancel reason travels in the URL. |
| S4 | Low [Confirmed] | Fonts from Google at runtime. |
| S5 | Low [Confirmed] | Open registration with no rate limit; token in `sessionStorage`; `ddl-auto=update`. |

### 3.3 Backend, database and performance

| ID | Priority | Finding |
|---|---|---|
| P1 | Medium [Confirmed] | The schedule loads and filters **every booking ever** in memory (89 rows, 56 KB today). |
| P2 | Medium [Confirmed in code] | The vehicle lists and the dashboard also load every booking to count a few things. |
| P3 | Low [Assumption] | No indexes declared for the date and status queries. Check on MySQL. |
| P4 | Low [Confirmed] | No health check, no request id. |
| P5 | Low [Confirmed live] | A repeated booking request answers `409 "already has a service booked"`; nothing is duplicated, but a retry looks like a failure. |
| P6 | Positive | The center row lock covers booking, status changes and service edits, with parallel-thread tests. |

### 3.4 Front end, UX and accessibility (Edge, 1440 and 390 px; axe WCAG 2.2 AA, light mode)

| ID | Priority | Finding |
|---|---|---|
| U1 | **High** [Confirmed, measured] | **Schedule:** 17,476 px tall on a laptop and 20,896 px on a phone, 69 controls under 44 px, 39 contrast failures, no paging, and today's work is not separated from history. |
| U2 | **High** [Confirmed, measured] | **Booking page: 36 contrast failures,** mostly the small coloured "free" text in the day grid. It is 3,092 px tall on a phone, with the summary and the Book button at the end. |
| U3 | Medium [Confirmed live] | Dialogs **close on an outside click** and discard what was typed. |
| U4 | Medium [Confirmed, measured] | Controls under 44 px on every page: sign-in 4, My services 10, My vehicles 14, Book 7, Dashboard 6, Vehicles 47, Services 17. |
| U5 | Medium [Confirmed, measured] | Contrast failures also on the dashboard (7) and one on most other signed-in pages. |
| U6 | Medium [Confirmed on screen] | A photo banner with text over it takes the top of every page; on a phone the admin's list starts more than half a screen down. 40 vehicles make a 7,450 px page. |
| U7 | Low [Confirmed in code] | Status filters claim to be tabs without panels. |
| U8 | Positive | Free bays per day before choosing, an estimate that follows the vehicle kind, a progress tracker, and no sideways scroll on any page. |

### 3.5 Engineering

| ID | Priority | Finding |
|---|---|---|
| T1 | Medium [Confirmed] | Backend tests exist and pass (38); **no front-end or browser tests**, no CI. |
| T2 | Low [Confirmed] | `tsc` clean; `oxlint` reports warnings (5 lines). |

---

## 4. Questions needing a business answer

| # | Question | Affects |
|---|---|---|
| Q1 | How many open bookings or vehicles may one customer have? | B3 |
| Q2 | What happens to a vehicle that does not arrive? Who records it, and when is the bay released? | B5 |
| Q3 | Which days and hours is the center open? Is there a latest time for same-day bookings? Holidays? | B6 |
| Q4 | May the final bill exceed the estimate without the customer agreeing? By how much? | B7 |
| Q5 | How is ownership of a number checked, and how does a vehicle change owner? | B8 |
| Q6 | May a booking be moved, and until when? | B11 |
| Q7 | Which notification channel exists? | B13 |
| Q8 | Are there several centers, or bays that only fit some vehicle kinds? | design of bays |

---

## 5. Recommended roadmap

Existing request shapes stay; changes are additive unless marked.

* **Phase 0 (safety):** S1, S2, S4.
* **Phase 1 (correctness):** B1 (check every booked day); B2 (store the name and length on the booking when it is made; existing bookings take theirs from their own dates and the current name); B4 (a vehicle in service keeps its bay until it is completed: **this lowers availability when a job is late, please confirm**); B9 (accept Bharat-series plates); B10 (no model year beyond next year: **please confirm**); B12 (offer up to 60 days on screen); S3, P1, P2 paging and database queries, P4. Tests with each.
* **Phase 2 (redesign):** U1 to U7 with the design system used for the last three projects; unit and browser tests.
* **Phase 3 (needs answers):** B3, B5 to B8, B11, B13.
* **Phase 4 (quality):** migrations, cookie sign-in, Docker and CI.

---

## 6. UI/UX proposal

Taste Skill rules as before: operational screens use its system rules, not its landing-page rules. Self-hosted fonts, square cards,
44 px targets, no photo banners over content. Vehicle photos stay where they identify a vehicle. Accent: a **workshop orange-brown**, to
stay distinct from the three earlier projects (the final shade chosen to pass contrast in light and dark).

* **Schedule (the garage's main screen):** opens on **Today**: in service, arriving today, then overdue; tabs for upcoming and history with paging; one clear next-step button per row.
* **Dashboard:** bays in use as the headline, a 14-day load chart with labels, late jobs called out.
* **Book:** vehicle, service, day as before, with a week-by-week day picker, readable "3 free / Full" text, and a summary bar with the Book button that stays visible on a phone.
* **My services and vehicles:** compact rows, upcoming first, history a page at a time.
* **Shell:** side rail for the admin with a count of today's arrivals; a menu on phones.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Storing name and length on bookings needs new columns | Nullable, filled on read from existing data; check on MySQL |
| Holding the bay for late jobs can make a day read as overbooked | Show it as a warning to the garage; never cancel anything automatically |

---

## 8. What was verified, and what was not

**Verified:** read the backend service, entities and main screens; ran the app on in-memory H2; reproduced B1, B2, B3, B6 to B10, S1 and P5 through the API; measured every signed-in page at two widths; checked a production build for demo passwords; `tsc` clean. Servers stopped afterwards; no page errors. Backend tests last ran on the current code with all 38 passing (2026-12-02).

**Not verified:** MySQL; the Postman collection; dark mode; real devices and screen readers. B4 and B5 were read in the code, not reproduced, because past dates cannot be booked through the API.

**Files created by this audit:** this document and screenshots in `docs/review/evidence/`.

---

## 9. Decisions needed

1. Approve Phases 0 to 2?
2. Should a late vehicle keep its bay until completed (B4)?
3. Is it acceptable to refuse model years later than next year (B10)?
4. Any answers to Q1 to Q8 you already know.
