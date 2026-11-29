# Appointment Booking ("Slotwise", use case 20): audit and redesign proposal

Status: **Stages 1 to 4 complete. Waiting for approval (Stage 5). No source code has been changed.**
Reviewed: 2026-11-29. Folder: `Hackathon/appointment-booking`. Source case: `cases/All_Cases.docx`, use case 20.

Legend: **Confirmed** = seen in the code, a test run or a measurement in a real browser. **Assumption** = likely but not proven. **Question** = needs a business decision; no rule has been invented. Priorities: Critical, High, Medium, Low.

---

## 0. First, a repository problem that is bigger than this project

While starting this audit I found that **the source of this project (and of 18 others) had been deleted from disk**, and that **your old default MySQL password is now in pushed git history**.

| Fact | Evidence |
|---|---|
| At 01:13 on 28 Nov every Hackathon project except `food-delivery` lost all its source. Only `node_modules`, `target` and `dist` were left, and `Hackathon/README.md`, `.gitignore` and `cases/` were gone | folder listing: 0 source files in 19 projects |
| Cause | a commit titled "ICC: six-step problems…" (`83fb296`, 01:09) swept 2,179 untracked Hackathon files into itself; it was **reverted** at 01:13 (`4a5663e`), and a revert deletes the files the commit added |
| Nothing is lost | all of it is in commit `83fb296` (appointment-booking: 123 files). I restored **only this project** into the working tree (add-only, nothing staged). The other 18 projects, `README.md`, `.gitignore` and `cases/` are still missing from disk |
| **The old default MySQL password is on the remote** | `origin/main` is `4a5663e`, so `83fb296` has been pushed to `github.com/Mohit26Bali/CSB-Training`. 41 files in that commit contain the password (every project's `application.properties` and README). The tip no longer has it, **the history does** |

What this means: treat the MySQL root password as exposed (rotate it; it is also stored in your user environment variables, update those too). Whether it is exposed to the public depends on whether the repository is public; I have not checked. Removing it from history needs a history rewrite and a force-push, which is your decision (section 9).

---

## 1. Executive summary

The project is a **strong core on the same template as Project 01**. The hard part, concurrency, is done well: a slot cannot be double-booked, overlapping slots and a customer's overlapping appointments are refused, and booking, confirming and cancelling lock the slot row first. There are 34 passing backend tests, including parallel-thread tests. The slot and calendar model fits the case.

What is wrong, in order of importance:

1. **Deployment safety (High):** the same default database password, JWT key and seeded demo accounts as Project 01 were.
2. **A double click or retry gives the wrong answer (High):** the same customer booking the same slot twice gets "This slot has just been taken" although their own booking succeeded.
3. **One customer can take over a provider's calendar (High):** there is no cap on live appointments. I booked **30 at once** with one new account.
4. **Pending requests never expire (High, needs an answer):** a pending request holds its slot until the slot's start time. The seed data has 50 pending requests for one provider.
5. **Missing appointment basics (Medium):** no reschedule, no completed or no-show state, no way to block a day off, no recurring availability, no way to create or disable providers (the case mentions an admin).
6. **The provider's daily screen is hard to use (High, measured):** the Appointments page has **129 controls under 44 px and 153 contrast failures**, no paging and no bulk confirm; the provider dashboard scrolls sideways on a phone (92 px); the booking page has structural accessibility errors.
7. **Unbounded lists:** the provider's appointments (119 rows, 63 KB) and the customer's list load every row ever made.

Nothing needs a rewrite. Because Project 01 already produced a design system, the redesign here is mostly applying it (section 9), which is far cheaper than designing from scratch.

---

## 2. What the project is

**Purpose (`docs/USECASE.md`):** customers book appointments with service providers; providers confirm or cancel; slots cannot be double-booked, past slots cannot be booked, only providers confirm or cancel. Bonus: calendar UI, search, cancellation reason.

**Roles:** `CUSTOMER` and `SERVICE_PROVIDER`. There is **no ADMIN role** (the case says "SERVICE_PROVIDER/ADMIN" and "Admin creates available slots").

**Stack:** Spring Boot 4.1.1, Java 17, JPA, MySQL (H2 in tests), JWT with a hand-written filter; React 19, TypeScript, Vite, Tailwind 4, TanStack Query. Backend port 8120, front end 5120, database `appointment_booking`.

**Data:** `users`, `providers` (profile), `slots` (provider, start, end, closed), `appointments` (slot, customer, status PENDING/CONFIRMED/CANCELLED, note, who confirmed or cancelled and why).

**API (all JSON, Bearer token):** auth (login, register, me); `GET /api/providers`, `GET /api/providers/{id}/slots`; customer `POST /api/appointments`, `GET /api/appointments/my`, `DELETE /api/appointments/{id}?reason=`; provider slots (list, create, bulk up to 24, withdraw), appointments (list, confirm, cancel with reason), profile, dashboard.

**Screens:** customer: find a provider, a provider's page with a 7-day picker and slot buttons, my appointments. Provider: dashboard, week calendar, appointments, profile.

### Business rules (all confirmed in `AppointmentService`, tested)
A slot has at most one live (pending or confirmed) appointment; past slots cannot be booked; slots are created for the future, up to 60 days ahead, 15 to 180 minutes, ending the same day, with at most 24 at once; a provider's slots cannot overlap; a customer cannot hold two overlapping live appointments; only the provider confirms or cancels, and cancelling needs a reason; only pending can be confirmed; a customer cancels only their own and only more than 2 hours before the start; a slot with a live appointment cannot be withdrawn; self-registration creates customers only.

---

## 3. Findings

### 3.1 Security (same template as Project 01)

| ID | Priority | Finding |
|---|---|---|
| S1 | **High** [Confirmed] | A default MySQL password for the `root` user is in `application.properties` and the README, and **is on the remote** (section 0). *Fix:* no default, `DB_PASSWORD` required, a `dev` profile; rotate the password. |
| S2 | **High** [Confirmed] | A default JWT key is used when `JWT_SECRET` is unset, so anyone who read the repository can forge a provider token. *Fix:* required outside a `dev` profile. |
| S3 | **High** [Confirmed] | `app.seed.enabled=true` by default: provider and customer accounts with published passwords (`provider123`, `customer123`) in every environment. *Fix:* off by default; demo passwords out of production bundles. |
| S4 | Medium [Confirmed, tested live] | Lockout is per username only: **five wrong guesses locked `dr.rao` out for 15 minutes**, even with the correct password afterwards. A stranger can lock out any provider. *Fix:* per username and address. |
| S5 | Medium [Confirmed] | Open registration with no abuse control; I created accounts freely. Needs Q9-style verification decision. |
| S6 | Medium [Confirmed] | Token in `sessionStorage`, CSRF off (documented). Phase 4. |
| S7 | Medium [Confirmed] | `ddl-auto=update`, no migrations, connects as `root`. |
| S8 | Low [Confirmed] | Cancel reason travels in the URL (`DELETE ...?reason=`). |
| S9 | Low [Confirmed] | Fonts from Google at runtime. |
| S10 | Medium [Question Q9] | The booking note ("Need advice on a plan", "Report discussion") is free text that can hold **health information**, stored in plain text and shown to the provider. If this is a real clinic, that is sensitive data. |

### 3.2 Business logic and rules

| ID | Priority | Finding |
|---|---|---|
| B1 | **High** [Confirmed, tested live] | **A retry gets the wrong answer.** The same customer posting the same booking twice (double click, slow network) gets `201` then `409 "This slot has just been taken"`, although the slot was taken by *them*. They think it failed. *Fix:* an idempotency key, and recognising the customer's own appointment. |
| B2 | **High** [Confirmed, tested live; Q2] | **No cap on live appointments.** One new account held **30** at once and filled a provider's week (visible in the calendar screenshot). This blocks real customers and is trivial to abuse. *Fix:* a limit per customer (total, per provider, or per day), value from the business. |
| B3 | **High** [Confirmed; Q3] | **Pending requests never expire.** An unanswered request holds its slot until the slot starts, with no reminder, escalation or auto-release. The seed data shows 50 pending for one provider. *Impact:* slots blocked by requests nobody answered; customers left waiting. |
| B4 | Medium [Confirmed absent; Q4] | **No reschedule.** A customer must cancel (more than 2 hours ahead) and rebook, and may lose the slot in between. |
| B5 | Medium [Confirmed; Q5] | The 2-hour cancellation notice is hard-coded for every provider. Inside the window the customer cannot cancel at all ("contact the provider") and the app offers no way to contact them. No late-cancel or no-show policy. |
| B6 | Medium [Confirmed; Q6] | **No completed or no-show state.** A past confirmed appointment stays CONFIRMED forever; "previous" is derived from the clock. The provider cannot record attended or no-show, and the dashboard cannot count either. |
| B7 | Medium [Confirmed; Q8] | **Provider operations:** no "block this day", no "cancel everything on this date" (each live appointment must be cancelled one by one with a reason), no recurring weekly availability (documented limitation), so a 60-day calendar means repeated bulk creation. |
| B8 | Medium [Confirmed absent; Q1] | **No admin.** The case says an admin creates slots and the README says providers "are created by the practice", but there is no screen or API to create, edit or disable a provider; only the seed does. |
| B9 | Medium [Confirmed; Q11] | **Time:** `LocalDateTime` with no zone, the server's clock for every "is it past" and notice check (the README says so). Wrong for anyone in another zone or a server in another zone. |
| B10 | Low [Confirmed; Q7] | No minimum lead time: a slot starting in 5 minutes can be booked. |
| B11 | Low [Confirmed; Q8] | One kind of slot per provider: no appointment types, durations per type or fees. |
| B12 | Low [Confirmed absent; Q10] | No notification when a provider confirms or cancels (documented); a customer learns only by opening the app. |

### 3.3 Backend, database and performance

| ID | Priority | Finding |
|---|---|---|
| P1 | Medium [Confirmed, measured] | **Unbounded lists.** The provider's appointments page loads **every appointment ever** (119 rows, 63 KB) and filters in memory; the customer's list and the dashboard do the same. Grows without limit. *Fix:* SQL filtering and paging, the same shape as Project 01. |
| P2 | Low [Confirmed] | The provider list loads every open slot of the next 14 days for all providers to count them. Fine for 5 providers, not for 500. |
| P3 | Medium [Assumption] | Indexes: only keys and uniques exist; the queries filter on `slots(provider, start, closed)` and `appointments(slot, status)`. Verify on MySQL. |
| P4 | Low [Confirmed] | No health check, no request id on responses or logs. |
| P5 | Low [Assumption] | The "one live appointment per slot" and "no overlapping slots" rules are enforced by row locks and queries only, with no database constraint as a safety net. The locking is sound and tested; a constraint would be a second line of defence. |
| P6 | Positive | Concurrency is handled well and tested with parallel threads (five racing bookings make one; two creating the same window make one set). |

### 3.4 Front end, UX and accessibility (measured in Edge at 1440 and 390 px; axe WCAG 2.2 AA)

| ID | Priority | Finding |
|---|---|---|
| U1 | **High** [Confirmed, measured] | **The provider's main screen fails.** Appointments page: **129 controls under 44 px** (Confirm and Cancel are 36 px high) and **153 colour-contrast failures** (axe), on a list of 119 with **no bulk confirm** for 50 pending. This is what a provider does all day. |
| U2 | **High** [Confirmed, measured] | **The provider dashboard scrolls sideways on a phone** (92 px) and the provider navigation row is cut off ("Profile" is half visible). |
| U3 | Medium [Confirmed, measured] | **The booking page has structural accessibility errors:** the day picker uses `role="tablist"` on a list (axe: `aria-required-parent`, `aria-required-children`, `listitem`), plus a contrast failure. Day buttons are about 46 px wide on a phone. |
| U4 | Medium [Confirmed] | Taken, past and withdrawn slots all show as identical struck-through buttons; a day can show nine dead buttons and two live ones, which clutters the choice that matters. The slot shows only a start time. |
| U5 | Medium [Confirmed] | The book dialog closes on a stray click outside and discards the typed note; no focus trap, no scroll lock (same template as Project 01). |
| U6 | Medium [Confirmed, measured] | Tap targets: navigation links 32 px, theme toggle 36 px, on every page (5 to 24 small controls per page). |
| U7 | Medium [Confirmed] | A 160 px photo banner with text over a busy photograph sits above every page (the same template pattern as Project 01). |
| U8 | Low [Confirmed] | Dark mode by overriding utility classes; Google Fonts; two React lint warnings (`Date` called during render). |
| U9 | Positive | A week calendar coloured by state, a calendar that auto-picks the first day with open slots, clear errors, a mandatory cancellation reason. |

### 3.5 Engineering

| ID | Priority | Finding |
|---|---|---|
| T1 | Medium [Confirmed] | The project is **not at `HEAD`** in git: it exists only in the reverted commit (section 0). |
| T2 | Medium [Confirmed] | 34 backend tests pass; **no front-end or browser tests**; no CI. |
| T3 | Low | No Docker, no OpenAPI. |

---

## 4. Questions needing a business answer

I have not invented any of these rules.

| # | Question | Blocks |
|---|---|---|
| Q1 | Is there an admin (practice manager) who creates providers and manages slots, as the case says? | B8 |
| Q2 | How many live appointments may one customer hold: in total, per provider, per day? | B2 |
| Q3 | What happens to a request the provider never answers: auto-expire, auto-confirm, remind? After how long? | B3 |
| Q4 | Can a customer or a provider reschedule? Until when? | B4 |
| Q5 | Is the 2-hour notice right for every provider? What about late cancellations and no-shows? | B5 |
| Q6 | Should appointments end in "completed" or "no-show"? Who records it? | B6 |
| Q7 | Is there a minimum lead time to book? | B10 |
| Q8 | Do providers have appointment types, different lengths or fees? Recurring weekly hours? | B7, B11 |
| Q9 | Is the booking note health information? Any privacy, consent or retention rules? | S10 |
| Q10 | Which notification channel exists (e-mail, SMS)? | B12 |
| Q11 | One location and one time zone, or several? | B9 |

---

## 5. Recommended roadmap

Preserve behaviour and API shapes; changes are additive unless marked.

* **Phase 0 (safe):** S1 to S3, S8, S9, the required-settings check, a `dev` profile, and commit the project to git.
* **Phase 1 (correctness and performance):** B1 idempotent booking and a clear answer when it is your own booking; P1 paging and SQL filtering; P3 indexes; P4 health and request ids; S4 throttling per address; B9 zone-aware times; an audit trail of who did what. Tests with each.
* **Phase 2 (redesign):** U1 to U8, using the design system from Project 01 (section 6).
* **Phase 3 (needs answers):** B2, B3, B4, B5, B6, B7, B8, B10 to B12 as the answers allow. **B2 and B3 are the two I would answer first**; they decide whether the system can be abused or clogged.
* **Phase 4 (quality):** migrations, cookie auth, Docker and CI.

---

## 6. UI/UX proposal

The Taste Skill guidance and the design system from Project 01 apply here unchanged: semantic tokens with dark mode from the same tokens, self-hosted fonts, square hairline cards, one accent, 44 px targets, visible labels, tabular figures. By area:

* **Customer (place rules):** a provider page that **shows only bookable times** (with a count of what is open), a day strip that is a proper list of toggle buttons, the chosen slot shown with its length in the confirmation, a confirmation page instead of a dialog that can lose the note, and My appointments with the cancel deadline shown in words ("Cancel until 2:30 pm").
* **Provider (operational, system rules only):** the Appointments page becomes a **work queue**: to-confirm first, 44 px Confirm and Cancel, **select several and confirm**, filters kept; a side rail on a laptop and a top bar below; a compact dashboard; the week calendar keeps its colour coding and gains a time axis. No photo banners.
* **Look:** keep the name Slotwise and the violet it uses? The Taste Skill never uses violet; **I would move the accent to a calm teal or blue** (a medical/booking tone) and say so in the report. This is a visual decision for you.

Cost: because the components, tokens, test suite and layout already exist from Project 01, Phase 2 here is mostly mapping screens onto them.

---

## 7. Risks and dependencies

| # | Risk | Mitigation |
|---|---|---|
| R1 | The project is not under version control at `HEAD`, and the next "add everything" commit would put the default password back into history | Remove the password first (Phase 0), then commit only this folder |
| R2 | Anyone with the repository history has the old database password | Rotate it now |
| R3 | The other 18 projects are still missing from disk | Restore them from `83fb296` (your decision, section 9) |
| R4 | `tools/apply_look.py` would overwrite a redesign | Detach the project from the generator, as in Project 01 |
| R5 | B2 and B3 change behaviour customers can see | Introduce limits and expiry only with the answers to Q2 and Q3 |
| R6 | A real MySQL run is needed for indexes and the Postman collection | The owner runs it, as for Project 01 |

---

## 8. What I verified and what I did not

**Verified:** read all backend and front-end source; `./mvnw test` **34 passed** (1 + 7 + 26) with stored credentials removed; `tsc` clean; `oxlint` 2 warnings; ran the app on in-memory H2 and drove it in Edge at 1440 and 390 px as a customer and a provider; measured overflow, tap targets and axe violations per page; exercised the double-click, the 30-appointment cap, the unbounded list, the lock-out and the missing endpoints through the API. Servers stopped afterwards; no console errors.

**Not verified:** MySQL (indexes, schema); the Postman collection; real devices and screen readers; whether the GitHub repository is public.

**Files created by this audit:** this document and four screenshots in `docs/review/evidence/`. I also restored this project's source from commit `83fb296` (section 0). No source file was edited.

---

## 9. Decisions needed

1. **Approve the audit and roadmap** (or change it), including starting with Phases 0 to 2 and leaving Phase 3 until you answer Q1 to Q11 (B2 and B3 first).
2. **The repository incident:**
   * Rotate the MySQL root password (and the stored environment variables).
   * Is `CSB-Training` public? If so, do you want the password purged from history (rewrite plus force-push, your call), or accept the rotation as enough?
   * Shall I restore the other 18 projects, `README.md`, `.gitignore` and `cases/` from `83fb296` into the working tree? (Add-only; I would also advise never using "add everything" at the repository root again.)
3. **The accent colour:** move away from violet (my advice) or keep it.
