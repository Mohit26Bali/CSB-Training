# Community Maintenance Requests: audit (Stages 1 to 4)

Read-only. No project file was changed (`git status` shows only this new `docs/review/` folder). The backend ran on a throwaway in-memory database with the real database variables removed; both servers are stopped. My probes added test technicians and requests to that throwaway database, so the screenshots in `evidence/` were taken on a **fresh restart** with the original seed data.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot 4.1.1, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `RESIDENT`, `FACILITY_MANAGER` |
| Entities | `User`, `MaintenanceRequest` (category, description, location, priority, status, resident, technician, five timestamps, resolution notes), `Technician` (name, trade, phone, active) |
| Flow | a resident reports a problem; the manager assigns a technician (OPEN to ASSIGNED), starts the work, resolves it with notes (a resolved request can go back to IN_PROGRESS), and closes it; CLOSED is final. Ageing: under 2 days fresh, 2 to 4 ageing, 5 or more stale |
| Seed | 2 managers, 30 residents, 9 technicians (1 unavailable), 40 requests (7 open, 6 assigned, 7 in progress, 6 resolved, 14 closed) |
| Tests | 28 backend tests, all passing (18 service including two parallel-thread tests, 6 security, 3 settings, 1 context). No front-end or browser tests. |
| Already good | Safety pass (no default credentials), a row lock on every assignment and status change (parallel tests prove one wins), resolution notes mandatory, login lockout, field-level errors, a readable reference (MR-3042), a queue ordered by urgency then age, role checks, strict enum validation |

## 2. Audit findings

### Correctness (the ones that give wrong or confusing answers)

| # | Finding | Evidence |
|---|---|---|
| C1 | **Deactivating a technician races with assigning to them, and usually loses.** The "has active jobs" guard is a check with no lock, and assigning does not lock the technician, so a technician can end up **unavailable with a job assigned**. | probe: 25 rounds of "make unavailable" and "assign a request" at the same instant; **23 ended with an unavailable technician holding an active job** |
| C2 | **A request can be assigned to the wrong trade.** The screen lists matching technicians first, but the server accepts anyone: a stuck-lift request went to the garden technician with a 200 and no warning. | probe: `assign LIFT request to GARDEN technician` 200 |
| C3 | **Priority does not change how urgent the clock is.** Ageing counts whole days the same for every priority, so an **emergency** stays "fresh" for a day and "ageing" until day 5, and there is no target time or "overdue" state. In the seed, none of the 3 active emergencies is flagged; one is 3 days old and still only "ageing". | probe: emergencies `FRESH, FRESH, AGING` (1, 1, 3 days) |
| C4 | **Reassigning erases history.** The previous technician and the first assignment time are overwritten; nothing records who changed what or when, and nobody is recorded as having resolved or closed a request. The only history is the latest timestamps. | probe: `MR-3012` Ramesh Pillai to Anil Appliance Repairs; `assignedAt` replaced, no previous-technician field in the response |
| C5 | **Remarks on a status change are silently thrown away.** The API says `notes` is an "optional remark", but only a resolve keeps it. A manager's "Parts ordered, back Tuesday" on a start-work returns 200 and is gone; the resident never sees it. | probe: `IN_PROGRESS` with a remark: `resolutionNotes None`, resident sees nothing |
| C6 | **Duplicate reports are accepted without a word.** A neighbour and the same resident reporting the same lift fault produced three separate requests (MR-3041 to MR-3043). The manager sees three identical rows and cannot link them; nothing says how many residents are affected. | probe: three identical POSTs, 201 each |
| C7 | **A resident has no control after reporting.** They cannot cancel a request raised by mistake, add a detail, confirm that it was fixed, or say it was not (cancel, comment, reopen, confirm, edit all return 404 or 405). Only the manager can close, and CLOSED is final, so "resolved but still broken" has nowhere to go. | probe: `cancel` 404/405, `comment` 404, `reopen` 404, `confirm` 404, `edit` 405 |
| C8 | Times come from the machine's clock with no configured time zone (`LocalDateTime.now()` throughout), and ageing is in whole days. | `MaintenanceService`, `RequestResponse`, entity |
| C9 | Technicians cannot be edited (a wrong phone number or trade is permanent) or removed; only made unavailable. | no endpoint |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: the manager queue and the resident's list return everything and ignore `page` and `size` (`size=2` returned 40 and 5). The queue is 3,098 px tall on a desktop and **6,515 px on a phone** for the 20 requests that need attention. |
| S2 | **Every screen loads every request.** The queue, filters, search and sort run in Java after loading all rows; the technician workload (`activeJobs`) loads and groups everything, and is called by the technician list, the dashboard (twice, because the dashboard also builds the technician list) and each availability change. |
| S3 | The dashboard counts, ageing and category figures are computed from the full list in memory, not grouped in the database. |

### Operations

No `/api/health` (401), no `X-Request-Id`, no configured clock.

### Security checks (all passed)

Resident on the manager queue 403, manager raising a request 403, resident closing a request 403, no token 401, an unknown category or priority 400, a 1,001-character description 400, a blank location 400, resolve without notes 400, a closed request cannot change, residents see only their own requests. No secrets in the repository after the safety pass.

## 3. Front end

Measured in Microsoft Edge at 1440, 768 and 390 px, plus dark mode on the queue.

| Check | Result |
|---|---|
| Sideways scroll | none at any size |
| Axe (WCAG 2.2 AA) | **colour-contrast failures on the Technicians page** (5 elements at each width, the dimmed card for an unavailable technician); every other page clean, including the login page and dark mode |
| Touch targets under 44 px | queue 49 / 49 / 45, technicians 15 / 6 / 11, my requests 9 / 9 / 7, dashboard 5 / 5 / 1 (at 1440 / 768 / 390) |
| Console errors | none |

Design problems seen:

1. **A stock photograph on every page** (a hand with a drill, a building facade, a switchboard) uses 190 px of height before the work starts, and the login page loads three hero photos of about 1.3 MB.
2. **The manager queue is a long scroll of cards with one button each.** No table, no sort control, no per-status counts on the tabs, no detail view, and no way to see what happened to a request (who, when, what changed).
3. **No request detail at all**: neither the resident nor the manager can open a request to see its timeline, notes and who was involved.
4. **The Technicians page calls an unavailable technician "Closed"**, while the button beside it says "Make available".
5. **The demo logins (`manager123`, `resident123`) are shown on the login page in the production build** (`config.ts`, not limited to development).
6. Fonts load from a web service; **no unit tests or browser tests**.

## 4. Recommendations

### Phase 0 and 1: backend (the same pattern as the other projects)

1. **Close the technician race.** Assigning and making a technician unavailable both take the technician's row lock first (then the request's), so they cannot interleave. Parallel test: 100 rounds, none inconsistent. (C1)
2. **Trade mismatch is allowed but confirmed.** The assign response says `tradeDiffers`; the screen asks the manager to confirm; it is recorded. Technicians of the trade `OTHER` count as generalists. (C2, Q2)
3. **Priority-based targets.** Each request gets a `dueAt` from its priority and an `overdue` flag with hours overdue (additive fields); the queue puts overdue first within a priority; the dashboard counts overdue. The existing ageing badge stays. Targets are settings. (C3, Q1)
4. **A history for every request**: who and when for reported, assigned, reassigned (from and to), started, resolved, reopened, closed, cancelled, and every note; manager-only internal notes. `GET /api/requests/{id}/events`. Existing requests get events rebuilt from their timestamps on first start. A remark sent with any status change is now kept. (C4, C5, Q6)
5. **Resident controls**: `POST /api/requests/{id}/cancel` (while open or assigned, optional reason); `POST /api/requests/{id}/notes` (add a detail while it is active); `POST /api/requests/{id}/confirm` (fixed, which closes it); `POST /api/requests/{id}/reopen` (reason required, within 7 days of resolving, back to in progress and flagged). The manager's close stays. (C7, Q3)
6. **Duplicates**: the report response says how many active requests share its category and location (`similarOpen`); the manager can mark a request as a duplicate of another, which closes it with a note and raises the original's `reports` count. Nothing is blocked. (C6, Q4)
7. `app.timezone` clock; `GET /api/health`; `X-Request-Id`. (C8)
8. Technicians can be edited (name, trade, phone) with the same unique-name rule. (C9, Q5)
9. Optional `page`/`size` on every list, in SQL; search, status, priority, category, technician and ageing filters in SQL; `sort=urgency|oldest|newest|overdue`; per-status counts for the tabs in one grouped query; the dashboard and technician workload from grouped SQL instead of loading every request. (S1 to S3)
10. Tests for each rule, including parallel ones (technician race, two managers on one request, a resident cancelling while a manager assigns).

### Phase 2: front end

Hand-built system with the same kit as the finished projects, in an olive-and-brass workshop palette, self-hosted fonts, light and dark, contrast checked, no stock photos.

- **Manager: Requests** as a table on desktop and cards on a phone, with status tabs showing counts, filters, search, sort and paging; a **request panel** with the timeline, notes (public and internal), and the actions (assign with technicians sorted by trade and load and a trade-mismatch confirmation, start, resolve with notes, reopen, close, mark duplicate). Overdue and emergencies stand out.
- **Manager: Dashboard** with overdue, ageing, per-category and per-technician workload; **Technicians** with edit and clear "Available / Unavailable" wording.
- **Resident: My requests** with the five-step journey, a detail view with the full timeline, add a note, cancel, confirm or reopen; **Report a problem** that warns when the same problem is already reported.
- 44 px targets, visible focus, no sideways scroll at 390, 768, 1024, 1440; demo logins only in development; Vitest unit tests; Playwright end-to-end tests with axe in both themes.

### Phase 3 and 4 (not proposed to be built unless you ask)

Photo attachments, notifications by email or SMS, recurring maintenance schedules, costs and vendor invoices, resident satisfaction ratings. They need business rules the use case does not give.

## 5. Questions that change what I build

| # | Question | My default |
|---|---|---|
| Q1 | Response targets by priority? | **Resolve within: emergency 4 hours, high 24 hours, medium 3 days, low 7 days**, as settings. Overdue is shown, never enforced. |
| Q2 | Assigning a technician whose trade does not match? | **Allowed, with an explicit confirmation, and recorded.** (Alternative: refuse.) |
| Q3 | What may a resident do after reporting? | **Cancel while open or assigned; add notes; confirm fixed; reopen within 7 days of resolving (reason required).** No automatic closing. |
| Q4 | Duplicate reports? | **Warn when reporting; the manager can mark one as a duplicate of another** (closes it, counts it on the original). Nothing is blocked. |
| Q5 | Technicians: edit details and cap simultaneous jobs? | **Edit yes; no cap** (the workload is already visible). |
| Q6 | Internal notes the resident cannot see? | **Yes.** Residents see status changes, public notes and resolution notes, not reassignments or internal notes. |

## 6. What I will not change

Existing URLs and fields stay; new fields are added, not renamed. The status flow (open, assigned, in progress, resolved, closed, with the resolved-to-in-progress rework and the final closed), "assigned only by assigning", mandatory resolution notes, only active technicians can be assigned, the row lock on every change, the readable reference (MR-3042), the ageing thresholds (2 and 5 days, kept as the age badge), "residents see only their own requests", and the login lockout stay. No feature is removed. The demo accounts and seed data stay, shown on the login page in development only.

Nothing will be built until you approve. Say "approve" with your answers to Q1 to Q6 (or "yes to all"), or tell me what to change.
