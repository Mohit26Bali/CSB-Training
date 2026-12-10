# Asset Allocation (KitTrack): audit (Stages 1 to 4)

Read-only. No project file was changed (`git status` shows only this new `docs/review/` folder). The backend ran on a throwaway in-memory H2 database with the project's own demo data (no MySQL, no real credentials); the probes are repeatable scripts. Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot 4.1.1, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `ASSET_ADMIN` |
| Entities | `User`, `Asset` (tag, serial, name, category, brand, model, purchase date and price, condition, status, notes), `Assignment` (asset, employee, assigned by, due date, condition out and in, return request and receipt, notes, status) |
| Flow | admin registers an asset and assigns it (AVAILABLE to ASSIGNED); the employee raises a return request (RETURN_REQUESTED); the admin checks it in with a condition (AVAILABLE); AVAILABLE and IN_REPAIR can be swapped and either can be retired |
| Seed | 2 admins, 30 employees, 56 assets (25 available, 21 assigned, 4 return requested, 3 in repair, 3 retired), full assignment history |
| Tests | 32 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; a row lock on the asset (and employee) for every assignment, return and status change, and it holds: in 10 of 10 parallel "two admins assign the same asset" races exactly one won and the other got a clear 409 with the holder's name; 8 parallel assigns to one employee gave exactly 5 successes (the limit) and 3 refusals; every assignment is kept, so history is complete; search by serial or tag ignores case, spaces and dashes; field-level validation errors; role checks on every endpoint (employee on an admin endpoint 403, no token 401, another employee's return 403) |

## 2. Audit findings

### Correctness and business rules (give wrong or incomplete answers)

| # | Finding | Evidence |
|---|---|---|
| C1 | **No way to record a lost or stolen asset.** The only exits are RETIRED (read-only, "cannot be used again") and the return flow, which needs the employee to ask. An asset that never comes back, or is stolen, stays ASSIGNED for ever, is counted as "out", sits in the overdue list and keeps counting against its holder's five-asset limit. | `PUT .../status {LOST}` returns 400; `AssetStatus` has no such value |
| C2 | **The admin cannot take an asset back without the employee asking first** (a leaver, a walk-in handover, an employee on leave). Checking in is refused until a return request exists. | `PUT /assignments/{id}/accept` on an ASSIGNED row returns 409 "The employee has not asked to return this asset yet" |
| C3 | **A mistaken assignment cannot be undone, corrected or transferred.** There is no cancel, no due-date extension, no hand-over to another person (the only route is employee request, then admin check-in, then a new assignment, leaving two history rows and a gap). | `DELETE`, `PUT` and `POST .../transfer` on an assignment return 404 |
| C4 | **An employee cannot withdraw a return request** they raised by mistake, and a return request has no "when will I hand it in". | `EmployeeController` has no withdraw endpoint (only `.../return`); once RETURN_REQUESTED the employee can do nothing |
| C5 | **A POOR-condition asset can be assigned without a word.** The register shows it as Poor, but assigning it succeeds silently (and check-in always makes an asset AVAILABLE even in POOR condition; the README says so and leaves it to the admin to send it to repair). | assigned a POOR asset: 201, no warning |
| C6 | **Edits to an asset are untracked.** Changing a condition, tag, price or notes records nothing: not who, not when, not what it was before. Only assign and return are in the history. A condition changed from GOOD to POOR (or a price edited) cannot be traced. | `PUT /admin/assets/{id}` returned 200; the response has no changed-by or updated-at, and there is no events endpoint (404) |
| C7 | **Dates and times come from the server's clock with no configured time zone** (`LocalDate.now()` and `LocalDateTime.now()` throughout), so "due today", "overdue" and "purchase date in the future" change with the machine's zone. | `AssetService`, `Assignment`, `DataInitializer` |
| C8 | **Employees who leave are invisible.** The employee list shows only enabled users, but an employee who is disabled while still holding assets drops out of every admin screen except the asset's own row. There is no "leaver" view of what they still hold. | `employees()` filters `User::isEnabled`; no endpoint for holdings by disabled users |
| C9 | The far-future due date is accepted (2099-01-01 returned 201), and there is no cap on the length of loan. | probe |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: the register, employee list, assignments and history ignore `page` and `size` (`size=2` returned 56, 30 and so on). The register page is 7,168 px tall on a laptop and 20,101 px on a phone with 104 assets. |
| S2 | **Every list loads everything and filters in Java.** The register loads all assets, then all open assignments, then filters, searches and maps in memory; the dashboard loads every asset and every open assignment and counts them with streams (README "known limitations" already admits it). |
| S3 | Holders are looked up by loading every open assignment for each register request (`holders()`), so a single asset detail call also loads them all. |

### Operations and security

| # | Finding |
|---|---|
| O1 | No health endpoint (`GET /api/health` is 401 because it is not public; there is none). |
| O2 | No `X-Request-Id` on responses or log lines, so a report of "it failed at 3 pm" cannot be tied to a log. |
| O3 | Enum columns (`AssetStatus`, `AssetCategory`, `AssetCondition`, `AssignmentStatus`, `Role`) are plain `@Enumerated(STRING)`. On MySQL Hibernate makes these native `ENUM` columns that `ddl-auto=update` never widens, so **adding LOST (C1) would be refused on an existing database** unless every enum is mapped as text first. The same fix was needed in Scholarship and Maintenance. |
| O4 | In-memory login throttling and `sessionStorage` JWT (documented limitations, unchanged). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos used as content.** Every asset card shows one of six category photos (a laptop on a desk is used for every accessory), and every page has a stock banner. They add weight and no information, and one photo for a whole category looks wrong beside the asset it is meant to be. | `public/assets`, `public/banner`, `public/hero` (14 images), `AssetPhoto` |
| F2 | **Contrast failures:** 15 nodes on the register page in light mode, 3 in dark. | axe (WCAG 2.2 AA) |
| F3 | **Tap targets:** 343 controls under 44 px on the register at every width (every card has two to four small buttons), 13 on the returns page, 6 on the dashboard. | measured |
| F4 | **The register is a wall of cards with truncated names** ("Jabra Evolv...", "Logitech M..."): 7,168 / 16,206 / 20,101 px tall at 1440 / 768 / 390 px, no table view, no sort, no paging; the dashboard also scrolls sideways at 1440 px. | screenshots, measured |
| F5 | **Demo passwords are in the production bundle** (`config.ts` lists the accounts and the login page imports them without a development guard). | `config.ts` |
| F6 | No front-end tests and no browser tests. | |

Passes: no console errors on any page; no horizontal scroll except the dashboard at 1440; the employee pages are short and readable; light and dark themes exist.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Lost or stolen assets (C1): a LOST status the admin sets on a held or available asset, which closes the assignment as "lost" (kept in history), frees the holder's slot and cannot be undone except by an admin marking it "found" (back to AVAILABLE)? | Yes: `LOST` (from any non-retired state), and `FOUND` brings it back to AVAILABLE |
| Q2 | Direct check-in (C2): may the admin check an asset in without a return request, with the condition recorded? | Yes: same endpoint, request becomes optional, history shows "checked in by admin" |
| Q3 | Mistakes and moves (C3, C4): admin can cancel a wrong assignment (while nothing has been used: within 24 hours), change the due date, and transfer to another employee in one step; the employee can withdraw a return request until the admin checks it in? | Yes to all; each is recorded in the history |
| Q4 | POOR assets (C5): assigning needs a confirmation ("This asset is in poor condition. Assign anyway?"), and check-in in POOR condition proposes IN_REPAIR rather than AVAILABLE? | Confirm to assign; check-in keeps AVAILABLE but the dialog offers "send to repair" |
| Q5 | Asset edits (C6): an edit history (who, when, which fields, old and new) shown on the asset? | Yes, a change log per asset |
| Q6 | Employee who leaves (C8): an admin view of what each disabled employee still holds, with a one-click "collect all" that moves them to return requests? | Yes: a "Leavers" filter on the Employees view; no automatic action |
| Q7 | Stock photos (F1): remove them and show a drawn category icon instead? | Yes |

## 4. Proposed plan

**Phase 0, already in place.** Row locks, one-holder rule, five-asset limit, role checks: keep unchanged and keep their tests.

**Phase 1, backend.**
1. Map every enum as text and add `SchemaUpgrade` (same pattern as Maintenance) before adding `LOST`.
2. `Clock` with a configured time zone for every date and time (C7); `GET /api/health`, `X-Request-Id` (O1, O2).
3. `AssetEvent` history for edits, status changes, assign, transfer, cancel, extend, lost and found, with actor and times; `GET /admin/assets/{id}/events` (C6).
4. New rules: `LOST`/`FOUND` (C1), direct check-in (C2), cancel, extend and transfer an assignment (C3), withdraw a return request (C4), confirm assigning a POOR asset (C5), cap on loan length (C9), leaver holdings (C8). All take the same asset (then employee) lock order; tests include parallel cases (transfer against check-in, lost against return request).
5. Paging and filters in SQL for the register, employees, assignments and history (ids first, then rows), `page` and `size` optional (S1 to S3); dashboard from grouped queries.
6. Tests: new service, API and parallel tests; the existing 32 stay green; extend the Postman collection (62 requests) with a new folder, original requests unchanged.

**Phase 2, front end.**
1. Remove stock photos (F1); drawn category icons; drop the demo passwords from production builds (F5).
2. Register as a table on wide screens and cards on a phone, with sort, paging, filters folded away on a phone, full names visible (F4); 44 px targets (F3); fix contrast (F2).
3. Asset drawer with its full history and change log; dialogs for assign (POOR confirm), check-in (with or without request), transfer, extend, cancel, lost/found; employee can withdraw a return request; leavers view.
4. Vitest unit tests and Playwright end-to-end tests (both roles, four widths, axe in light and dark, 44 px, keyboard).

**Phase 3.** README, completion report with measured before and after, screenshots, secret scan, local commit (no push).

**Risks.** The enum conversion could only be tested on H2 (try on a copy of the real database first). Direct check-in and cancel change who can close an assignment, so the history rows must keep "by whom" accurate (tested).

Waiting for your go-ahead (answers to Q1 to Q7, or "use the proposed defaults") before changing any file.
