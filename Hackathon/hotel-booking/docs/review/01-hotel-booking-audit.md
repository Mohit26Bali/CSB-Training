# Project 08: Hotel Room Booking ("Grand Stay") — audit and redesign proposal

Status: **Stages 1 to 4 complete. Waiting for approval (Stage 5). No source code was changed during this audit.**
Reviewed: 2026-12-08. Folder: `Hackathon/hotel-booking`. Source case: use case 8 (`docs/USECASE.md`).

Legend: **Confirmed** = reproduced on the running app, measured, or read directly in the code (said which). **Question** = needs a
business decision; no rule has been invented. Priorities: Critical, High, Medium, Low.

---

## 1. Summary

The core works: dates are validated, a room cannot have two overlapping confirmed stays, the check-out day is free for the next guest,
and bookings take a row lock on the room (tested with parallel threads). The safety defaults (signing key, database credentials, demo
data) were fixed in commit `6ac534a`.

In order of importance:

1. **The hotel confirms blind (High).** Confirming a booking silently cancels other pending requests for the same room and dates; nothing on the queue says they exist, or whose they are.
2. **A guest can hold several rooms for the same nights (High).** The README promises one booking per guest and dates; the code only checks the same room. Reproduced: a second room for the same dates was accepted, and the hotel could confirm it.
3. **Room details can be changed under a confirmed stay (Medium).** A room's capacity was cut from 4 to 1 below a confirmed party of 3.
4. **No limits on requests (Medium, needs an answer):** one new account sent 20 pending requests, and a stay three years ahead was accepted.
5. **The booking queue is one long list (Medium):** 495 bookings and 238 KB are loaded at once, filtered in memory.
6. **The screens carry the template's weaknesses (Medium):** small controls on every page (up to 30), a photo banner over every page, and a calendar that cuts guest names to "A.." on a phone-sized box.
7. **A stranger can lock the hotel admin out (Medium).**

Nothing needs a rewrite.

---

## 2. What the project is

**Purpose:** guests search rooms for dates and request a booking; the hotel confirms or cancels.
**Roles:** `CUSTOMER`, `HOTEL_ADMIN`.
**Stack:** Spring Boot 4, Java 17, JPA, MySQL (H2 in tests), JWT; React, TypeScript, Vite, Tailwind, TanStack Query. Ports 8108 and 5108.
**Data:** users, rooms (number, type, floor, price per night, capacity, amenities, open or closed), bookings (dates, guests, nights, total price, status, who confirmed or cancelled and why).
**Screens:** guest: Find a room, My bookings. Admin: Dashboard, Bookings, Calendar, Rooms.

### Rules confirmed in `HotelService`
Check-in not in the past, check-out after check-in, at most 30 nights; guests fit the room; no overlap with a confirmed stay; confirming releases overlapping pending requests for that room; a guest cancels only their own booking and only before the check-in day; the hotel must give a reason; a room with upcoming or current bookings cannot be closed. The price is fixed when the booking is requested.

---

## 3. Findings

### 3.1 Business logic

| ID | Priority | Finding |
|---|---|---|
| B1 | **High** [Confirmed live; Q1] | **Confirming releases other requests without saying so.** Confirming one request silently cancelled a rival for the same room and dates (`autoCancelled: 1`). The queue has no field, flag or count that tells the hotel a rival exists, so the choice between two guests is made blind. The guest of the released request gets only a generic reason. |
| B2 | **High** [Confirmed live; Q2] | **One guest, two rooms, same nights.** README rule: "a guest cannot hold two overlapping bookings of their own". The check is per room, so a second room for the same dates was accepted (`201`) and then confirmed (`200`). |
| B3 | Medium [Confirmed live] | **Capacity can be lowered under a confirmed stay.** Room 104 went from 4 to 1 guest with a confirmed party of 3. Price changes are safe (the booking keeps its price); capacity, and room type, are not protected. |
| B4 | Medium [Confirmed live; Q3] | **No limit on how many requests, or how far ahead.** 20 pending requests from one new account, and a stay three years away, both accepted. Pending requests do not block the room, so the harm is a flooded queue. |
| B5 | Medium [Confirmed in code; Q4] | **A pending request never expires.** One whose check-in passes stays pending (none in the demo data today); the queue sorts by soonest check-in, so stale ones sit at the top. |
| B6 | Medium [Confirmed in code; Q5] | **Cancellation is free and automatic until the day before check-in,** for every room and season, even for a confirmed stay. Check-in today cannot be cancelled by the guest at all. |
| B7 | Medium [Confirmed on screen; Q6] | **"Revenue this month" is bookings checking in this month,** including stays that have not happened and ones booked long ago. It is a forecast, not revenue. |
| B8 | Low [Confirmed in code] | "Today" is the server's date. |
| B9 | Low [Confirmed absent; Q7] | One price for every night: no weekends, seasons, taxes or deposits; no minimum stay. |
| B10 | Low [Confirmed absent; Q8] | No notification when a request is confirmed or released. |
| B11 | Positive | The release of rival requests is automatic and tested; the price is fixed at request time. |

### 3.2 Security

| ID | Priority | Finding |
|---|---|---|
| S1 | Medium [Confirmed live] | Lockout by username only: five wrong guesses locked `hoteladmin` out for 15 minutes, correct password included. |
| S2 | Medium [Confirmed] | The production build contains the demo usernames and passwords and buttons that fill them in. |
| S3 | Low [Confirmed] | Fonts from Google at runtime. |
| S4 | Low [Confirmed] | Open registration with no rate limit; token in `sessionStorage`; `ddl-auto=update`. |
| S5 | Low [Confirmed in code] | The guest's cancel reason travels in the URL (`DELETE …?reason=`). |

### 3.3 Backend, database and performance

| ID | Priority | Finding |
|---|---|---|
| P1 | Medium [Confirmed, measured] | The booking queue loads **every booking** (495 rows, 238 KB) and filters in memory. The same happens for a guest's list, the calendar (all bookings, then the month) and the dashboard. |
| P2 | Low [Assumption] | No indexes declared for room, status and date queries. Check on MySQL. |
| P3 | Low [Confirmed] | No health check and no request id. |
| P4 | Low [Confirmed live] | A repeated request answers `409`; the second click looks like a failure although the first worked. |

### 3.4 Front end, UX and accessibility (Edge, 1440 and 390 px; axe WCAG 2.2 AA, light mode)

| ID | Priority | Finding |
|---|---|---|
| U1 | **High** [Confirmed on screen] | **The queue gives no context to decide:** no rival requests, no room already taken or free on those dates, no guest history. |
| U2 | Medium [Confirmed, measured] | **Controls under 44 px on every page:** sign-in 4, rooms 10, my bookings 10, dashboard 6, admin bookings 29, calendar 8, admin rooms 30. |
| U3 | Medium [Confirmed, measured] | **Admin rooms is 5,353 px tall on a phone;** admin bookings keep growing with every booking. |
| U4 | Medium [Confirmed on screen] | **The calendar truncates guest names to one letter and a dot** on short stays, and on a phone it scrolls sideways inside a box the keyboard cannot reach (axe `scrollable-region-focusable`); one contrast failure. |
| U5 | Medium [Confirmed] | A 160 px photo banner with text over it sits above every page; room photos are 192 px wide cards on the search page. |
| U6 | Low [Confirmed in code] | Dialogs close on an outside click; filters claim to be tabs without panels. |
| U7 | Positive | Search shows the total for the whole stay and the nights; the calendar shows pending as dashed bars and confirmed as solid. |

### 3.5 Engineering

| ID | Priority | Finding |
|---|---|---|
| T1 | Medium [Confirmed] | 33 backend tests exist; **no front-end or browser tests**, no CI. |
| T2 | Low [Confirmed] | `tsc` clean; `oxlint` reports warnings (6 lines). |

---

## 4. Questions needing a business answer

| # | Question | Affects |
|---|---|---|
| Q1 | When two guests ask for the same room and dates, how should the hotel choose (first come, loyalty, price)? Should the guest whose request is released be told in words, and be offered another room? | B1 |
| Q2 | May one guest book several rooms for the same nights (a family, a group)? If yes, should the README rule be dropped? | B2 |
| Q3 | How many open requests may a guest have, and how far ahead may a stay be booked? | B4 |
| Q4 | How long may a request wait before it lapses? | B5 |
| Q5 | What is the cancellation policy: free until when, a fee after, different for some rooms? | B6 |
| Q6 | What counts as revenue: confirmed stays, stays completed, or money received? | B7 |
| Q7 | Are there weekend or seasonal prices, taxes, deposits or a minimum stay? | B9 |
| Q8 | Which notification channel exists? | B10 |
| Q9 | What is the check-in time, and may a guest book for tonight? | B6 |

---

## 5. Recommended roadmap

Existing request shapes stay; changes are additive unless marked.

* **Phase 0 (safety):** S1 (lockout per username and address), S2 (demo logins in development builds only), S3 (own fonts).
* **Phase 1 (correctness):**
  * **B1, U1 data:** each pending request in the queue carries the other live requests for the same room and overlapping dates (who, which dates, when requested) and whether the room is already confirmed for them. A released request says in words that the room went to someone else.
  * **B2:** enforce the README rule (**refuses a second live booking for the same nights; please confirm** (Q2), or drop the rule from the README instead).
  * **B3:** capacity and type cannot be changed below what an upcoming or current stay needs (same message style as closing a room).
  * B7: rename to "Confirmed stays checking in this month" and add completed stays separately. B8: the hotel's time zone (`APP_TIMEZONE`). S5: `POST /bookings/{id}/cancel` with a body (the old `DELETE` stays).
  * P1: filtering and paging in the database for the queue, a guest's list and the calendar; the dashboard counts in SQL. P3: `/api/health` and `X-Request-Id`.
  * Tests with each.
* **Phase 2 (redesign):** U1 to U6 with the design system used for the last five projects; unit and browser tests.
* **Phase 3 (needs answers):** B4 limits, B5 expiry, B6 cancellation policy, B9 pricing rules, B10.
* **Phase 4 (quality):** migrations, cookie sign-in, Docker and CI.

---

## 6. UI/UX proposal

Taste Skill rules as before: operational screens use its system rules, not its landing-page rules. Own fonts, square cards, 44 px targets, no photo banners over content. Room photos stay on the search results (they sell the room), with one photo per row on a phone. Accent: a **burgundy wine** (a hotel's upholstery). The earlier projects use teal, green, orange-brown and ink-blue, so this one stays distinct; the shade is chosen to pass contrast in light and dark.

* **Find a room:** dates, guests and type in one compact bar; results as rows with a photo, type, floor, capacity, amenities, the whole-stay total and one Book button; 20 at a time; the dialog keeps the guest's text on an outside click.
* **My bookings:** upcoming first with the cancel deadline in words, then past stays a page at a time.
* **Bookings (the hotel's queue):** pending first, each with **"Also requested: Name (dates), Name (dates). Confirming will release them."** and Confirm and Cancel at 44 px; filters kept; 20 at a time.
* **Calendar:** a month grid with room rows and a legend in words (confirmed, waiting), full guest names on hover and in a list below, and a day-by-day list on a phone instead of a sideways scroll.
* **Rooms:** a compact list with edit in a dialog, open or closed shown in words.
* **Shell:** side rail for the hotel with the number of requests waiting; a menu on phones.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Refusing a second room for the same nights (B2) changes behaviour | Confirm first; existing bookings are untouched |
| The queue's rival lookup adds queries | Load rivals for a whole page in one query |
| Restricting capacity changes may block an edit staff relied on | The message names the booking that needs the capacity |

---

## 8. What was verified, and what was not

**Verified:** read the service, entities, repositories and main screens; ran the app on in-memory H2; reproduced B1 to B4, S1 and the counts through the API; measured every page at two widths; checked a production build for demo passwords; `tsc` clean. Servers stopped afterwards; no page errors. The 33 backend tests were counted, not re-run, for this audit.

**Not verified:** MySQL; the Postman collection; dark mode; real devices and screen readers. B5 was read in the code: the demo data has no stale pending request, and past dates cannot be requested through the API.

**Files created by this audit:** this document and screenshots in `docs/review/evidence/`.

---

## 9. Decisions needed

1. Approve Phases 0 to 2?
2. B2: should a guest be **refused** a second room for the same nights (enforce the README), or may a guest book several rooms (drop the README rule)?
3. Any answers to Q1 to Q9 you already know (Q1 and Q5 matter most).
