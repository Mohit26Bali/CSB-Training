# Project 12: Leave Portal — audit and redesign proposal

Status: **Stages 1 to 4 complete. Waiting for approval (Stage 5). No source code was changed during this audit.**
Reviewed: 2026-12-02. Folder: `Hackathon/leave-portal`. Source case: use case 12 (`docs/USECASE.md`).

Legend: **Confirmed** = seen in the code, a test run or a measurement on the running app. **Assumption** = likely but not proven.
**Question** = needs a business decision; no rule has been invented. Priorities: Critical, High, Medium, Low.

---

## 1. Summary

The core is sound. The five rules in the use case are all enforced, an employee cannot decide their own request, and balances are
protected by row locks that are tested with parallel threads. The safety defaults (signing key, database credentials, demo data) were
fixed just before this audit (commit `6ac534a`).

What is wrong, in order of importance:

1. **Booking next year's leave shows this year's balance (High).** In December this misleads everyone who plans ahead.
2. **Requests are accepted for any year, past or future (High).** Leave in 2000 and in 2099 was accepted, each year with a fresh allowance.
3. **A manager approves blind (High).** No balance, no who-else-is-away, no warning: eight people were approved off on the same day.
4. **Anyone can create an account and get a full allowance (High, needs an answer).**
5. **A stranger can lock any user out for 15 minutes (Medium).**
6. **The screens carry the template's weaknesses (Medium):** small controls on every page, a form that throws away what was typed, a calendar that does not fit a phone.

Nothing needs a rewrite.

---

## 2. What the project is

**Purpose:** employees apply for leave and see their balance; managers approve or reject; approved leave updates the balance.
**Roles:** `EMPLOYEE`, `MANAGER` (managers also take leave). No HR or admin role.
**Stack:** Spring Boot 4, Java 17, JPA, MySQL (H2 in tests), JWT; React, TypeScript, Vite, Tailwind, TanStack Query. Ports 8112 and 5112.
**Data:** `users`, `leave_requests`, `leave_balances` (one row per user, year and type).
**Allowances** (fixed in code): annual 18, sick 10, casual 6, unpaid unlimited.
**API:** auth; `GET /api/leave/types|balance|my`, `POST /api/leave`, `DELETE /api/leave/{id}`; manager `GET /api/manager/leave`, `PUT .../approve|reject`, `GET .../calendar`.
**Screens:** sign in, register, My leave (balances, requests, request dialog), Review requests, Team calendar.

### Rules confirmed in `LeaveService`
End date not before start; at least one working day (Monday to Friday); start and end in the same year; balance must cover the days,
counting pending requests; no overlap with the employee's pending or approved leave, checked again at approval; only managers decide;
nobody decides their own; a decided request cannot be decided again; started leave cannot be cancelled; registration creates employees only.

---

## 3. Findings

### 3.1 Business logic

| ID | Priority | Finding |
|---|---|---|
| B1 | **High** [Confirmed on screen] | **Wrong balance for next year.** The request dialog and the balance cards only ever load the current year. With 1 February 2027 dates picked, the dialog said "You have **15** days available", which is the 2026 figure; the 2027 balance was 18. After submitting, the cards did not change, although the 2027 balance dropped to 13. The server is right; the screen is wrong. Evidence: `evidence/current-next-year-balance.png`. |
| B2 | **High** [Confirmed; Q1] | **No limit on how far back or ahead.** Accepted: leave in **2000**, leave in **2099**, and annual leave 40 days in the past, which a manager then approved. Every year gets a full allowance of its own. The balance screen refuses years outside last to next, so such requests are also invisible there. |
| B3 | **High** [Confirmed; Q2] | **Self-registration into an HR system.** Anyone who can reach the page gets an employee account with 18 + 10 + 6 days and can fill the managers' queue. 25 accounts were created back to back. There is no screen to create, disable or promote anyone. |
| B4 | Medium [Confirmed; Q3] | **Public holidays count as leave** (26 January was accepted as one casual day). Documented as a limitation. |
| B5 | Medium [Confirmed absent; Q4] | **No allowance management:** everyone gets the same fixed numbers, including someone who joined in December; no carry-over, adjustment or half days. |
| B6 | Medium [Confirmed in code; Q5] | **A pending request that is never answered** stays pending after its dates pass and keeps its days reserved. None were stale in the seed data. |
| B7 | Medium [Confirmed; Q6] | **Any manager decides anyone's leave.** There are no teams or reporting lines, and two managers can approve each other's. |
| B8 | Medium [Confirmed in code; Q7] | Approved leave that has started cannot be cancelled or shortened, even by a manager; returning early loses the days. |
| B9 | Low [Confirmed; Q8] | Unpaid leave is unlimited: almost a whole year was accepted in one request. A manager still has to approve it. |
| B10 | Low [Confirmed in code] | Cancelling records no time or person. For approved leave later cancelled, only the approval remains visible. |
| B11 | Low [Confirmed in code] | "Today" is the server's date, so the cancel cut-off shifts if the server runs in another time zone. |
| B12 | Low [Confirmed absent; Q9] | No notification when a request is decided, and none to managers when one arrives. |

### 3.2 Security

| ID | Priority | Finding |
|---|---|---|
| S1 | Medium [Confirmed live] | **Lockout by username only:** after five wrong guesses by "a stranger", the real user's correct password returned `429` for 15 minutes. This works against managers too. |
| S2 | Medium [Confirmed] | The production build still contains the demo usernames and passwords (`manager123`, `employee123`) and offers buttons that fill them in. |
| S3 | Medium [Confirmed] | No limit on registration (see B3). |
| S4 | Medium [Question Q10] | The free-text reason, including for sick leave, may hold health information, shown to every manager and stored as plain text. |
| S5 | Low [Confirmed] | Fonts are loaded from Google at runtime. |
| S6 | Low [Confirmed] | Token in `sessionStorage`, CSRF off (stateless, documented). |
| S7 | Low [Confirmed] | `ddl-auto=update`, no migrations. |

### 3.3 Backend, database and performance

| ID | Priority | Finding |
|---|---|---|
| P1 | Medium [Confirmed] | Lists are unbounded and filtered in memory (49 rows, 17 KB today). Fine for a demo; grows with every year of use. |
| P2 | Low [Confirmed in code] | Reading a balance **writes** rows when they are missing. |
| P3 | Medium [Assumption] | Indexes cover `employee_id` and `status`; date-range queries may want `(employee_id, start_date)`. Check on MySQL. |
| P4 | Low [Confirmed] | No health check and no request id on responses or logs. |
| P5 | Low [Confirmed] | Sending the same request twice answers `409 "You already have pending leave from …"`. Nothing is duplicated, but a retry after a lost response looks like a failure. |
| P6 | Positive | Row locks around submit, approve and cancel, with parallel tests. Another user's request is reported as "not found". A disabled account is rejected on its next request. |

### 3.4 Front end, UX and accessibility
Measured in Edge at 1440 and 390 px with axe (WCAG 2.2 AA).

| ID | Priority | Finding |
|---|---|---|
| U1 | **High** [Confirmed] | **The manager's decision screen has no context:** no remaining balance, no one else away on those dates, no team size. The API does not send them. Eight approvals for one day gave no warning. |
| U2 | **High** [Confirmed on screen] | See B1: the dialog states a balance that is not the one being spent. |
| U3 | Medium [Confirmed] | The request dialog **closes on a click outside it and discards the typed reason**. No scroll lock or focus trap. |
| U4 | Medium [Confirmed, measured] | **Controls under 44 px:** sign-in 6, My leave 11, request dialog 16, Review 18, Calendar 8. |
| U5 | Medium [Confirmed on screen] | **The calendar on a phone shows a little over three of seven days** and scrolls sideways inside a box that the keyboard cannot reach (axe `scrollable-region-focusable`). |
| U6 | Medium [Confirmed, measured] | The calendar has **8 colour-contrast failures** (days outside the month). No other page failed axe, in light mode or on My leave in dark mode. Dark mode was not checked on the manager pages. |
| U7 | Medium [Confirmed on screen] | On a phone the header takes three rows, then a 130 px photograph, then four tall balance cards; an employee's own requests start more than a screen down. On a laptop the photo banner pushes the review queue down by 160 px. |
| U8 | Low [Confirmed in code] | Filter buttons claim to be tabs (`role="tab"`) with no tab panels. |
| U9 | Low [Confirmed on screen] | Decisions show a username ("Approved by manager") rather than a name. |
| U10 | Positive | Live working-day count, clear field errors, a confirmation before cancelling that says what happens to the balance, and a plain explanation when a manager sees their own request. |

### 3.5 Engineering
| ID | Priority | Finding |
|---|---|---|
| T1 | Medium [Confirmed] | 39 backend tests pass; **no front-end or browser tests**, no CI. |
| T2 | Low [Confirmed] | `tsc` clean; `oxlint` reports 3 fast-refresh warnings in `ui.tsx`. |

---

## 4. Questions needing a business answer

| # | Question | Affects |
|---|---|---|
| Q1 | How far back may leave be requested (sick leave is often filed afterwards), and how far ahead? Is the answer different per type? | B2 |
| Q2 | May people register themselves, or does HR create accounts? Is an HR/admin role wanted? | B3 |
| Q3 | Which public holidays apply, and who maintains the list? | B4 |
| Q4 | Pro-rata for new joiners, carry-over, half days, manual adjustments? | B5 |
| Q5 | What happens to a request nobody answers before it starts? | B6 |
| Q6 | Are there teams or reporting lines? Who approves a manager's leave? | B7 |
| Q7 | May started leave be shortened, and by whom? | B8 |
| Q8 | Is there a cap on unpaid leave? | B9 |
| Q9 | Is there a notification channel? | B12 |
| Q10 | Who may read leave reasons, and for how long are they kept? | S4 |
| Q11 | How many people of a team may be away at once? (Showing who is away needs no answer; blocking approval does.) | U1 |

---

## 5. Recommended roadmap

Existing API shapes stay; changes are additive unless marked.

* **Phase 0 (safety):** S1 (lockout per username and address), S2 (demo logins in development builds only), S5 (own fonts).
* **Phase 1 (correctness):** B1 (balance follows the chosen year); B2 limited to what needs no decision: **refuse years the balance screen already rejects (before last year or after next year)**. This is a behaviour change: please confirm it. U1 data: send the employee's remaining balance and overlapping approved leave with each pending request. P1 paging, P4 health and request ids, B10 record who cancelled and when. Tests with each.
* **Phase 2 (redesign):** U2 to U9, using the design system from Food Delivery and Appointment Booking; unit and browser tests.
* **Phase 3 (needs answers):** B2 (exact limits), B3 to B9, B12, S4, Q11 limits.
* **Phase 4 (quality):** migrations, cookie sign-in, Docker and CI.

---

## 6. UI/UX proposal

The Taste Skill (design-taste-frontend) rules are used as for the last two projects: this is an operational app, so its system rules
apply and its landing-page rules do not. Same components, fonts handled locally, 44 px targets, visible labels, no photo banners.
Accent: **keep a green** (a calm leaf green) so the portal does not look like the booking app.

* **My leave:** balances as one compact row per type (a 2 by 2 block on a phone) so requests are visible at once; a year switch (this year, next year); upcoming separated from history.
* **Request dialog:** balance for the **year of the chosen dates**, days used and left after this request, no dismiss on outside click.
* **Review (the manager's main screen):** each request shows "12 days left, 9 after this" and "Also away then: Diya, Rohan", with Approve and Reject at 44 px; select several and approve.
* **Team calendar:** month grid on wide screens; on a phone a **day-by-day list** of who is away; readable out-of-month days; type shown in words as well as colour.
* **Shell:** side rail for managers on a laptop with a count of waiting requests; a menu on phones.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Limiting years rejects requests that were accepted before | Confirm the Phase 1 limit; existing rows are not touched |
| Pending counts and balances on the review list add queries | Load them in one query per page, not per row |
| New columns for cancellation | Nullable, added by `ddl-auto=update`; check on MySQL |

---

## 8. What was verified, and what was not

**Verified:** read the backend and the main front-end sources; 39 backend tests pass; `tsc` clean; ran the app on in-memory H2 and drove it in Edge at two widths; reproduced B1, B2, B3, B9, S1, P5 and U1 through the screen or the API; checked a production build for demo passwords. Servers were stopped afterwards; no page errors.

**Not verified:** MySQL; the Postman collection; the register page's appearance; manager pages in dark mode; real devices and screen readers.

**Files created by this audit:** this document and screenshots in `docs/review/evidence/`.

---

## 9. Decisions needed

1. Approve Phases 0 to 2?
2. In Phase 1, is it acceptable to refuse requests before last year or after next year?
3. Any answers to Q1 to Q11 you already know (Q2 and Q6 matter most).
