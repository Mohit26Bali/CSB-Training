# Customer Complaints (Complaint Desk): audit (Stages 1 to 4)

Read-only. No project file was changed (`git status` shows only this new `docs/review/` folder). The backend ran on a throwaway in-memory H2 database with the project's own demo data (no MySQL, no real credentials). Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `CUSTOMER`, `SUPPORT_AGENT` |
| Entities | `User`, `Complaint` (subject, description, category, priority, status, customer, assignee, resolution, rating, feedback, four timestamps), `ComplaintEvent` (timeline) |
| Flow | customer files (OPEN); an agent starts work (IN_PROGRESS), resolves with notes (RESOLVED), closes (CLOSED); resolved can go back to IN_PROGRESS; closed is final; the customer rates once |
| Tests | Backend tests all passing (the README says 26). No front-end or browser tests. |
| Already good | No default credentials; a row lock on every change, and it holds: 15 of 15 parallel "two agents resolve at once" races had exactly one winner; resolution notes are mandatory; a customer reading another's complaint gets 403; role checks on every endpoint; a stored timeline; field-level validation |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **The customer cannot say anything after filing.** No reply, no added detail, no withdrawal. The only thing they can ever send is one rating. | `/comments`, `/cancel` return 404 |
| C2 | **A customer cannot say "this is not fixed".** Only an agent can reopen a resolved complaint, and an agent can close it at once without the customer having seen the resolution. A closed complaint is final, so a 1-star "not refunded" rating changes nothing. | closed straight after resolving: 200; rated 1: 200; reopen after that: 409; `/reopen` for customers: 404 |
| C3 | **Reopening leaves stale information.** The old resolution text is still shown while work has restarted, the old rating stays, and the customer can never rate the second resolution. | after reopen the resolution "Delivered" was still returned, `canRate` false; "rate again" 409 |
| C4 | **No response or resolution targets.** The only measure is "waiting three days or more", the same for URGENT and LOW; nothing is flagged overdue and the queue cannot filter by it. | `statistics()`; no due date on the entity |
| C5 | **No internal notes.** Every note an agent writes is visible to the customer; there is nowhere to record a handover or a phone call privately. Notes can only be written together with a status change. | `/notes` 404; the customer sees the in-progress note |
| C6 | **Priority is whatever the customer picked, for ever.** An agent cannot correct it, so anyone can jump the queue by choosing URGENT. | `PUT .../priority` 404 |
| C7 | **Duplicates are accepted without a word**: the same customer can file the same subject again and again. | the same complaint filed twice: 201, 201 |
| C8 | Any agent can resolve a colleague's complaint; it stays assigned to the colleague. Nothing says this is intended. | `zoya.khan` resolved `agent`'s complaint: 200 |
| C9 | Times come from the server's clock with no configured time zone (`LocalDateTime.now()` throughout), so ages and the "last 7 days" chart move with the machine. | `Complaint`, `ComplaintService` |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: the queue and a customer's list return everything and ignore `page` and `size` (`size=2` returned 36). The queue page is 2,561 px tall with the demo data and the customer list 3,559 px. |
| S2 | **Every request loads every complaint.** The queue filters, searches and sorts in Java; statistics and the agent list load the whole table and count with streams. |

### Operations and security

| # | Finding |
|---|---|
| O1 | No health endpoint and no `X-Request-Id`. |
| O2 | Enum columns are plain `@Enumerated(STRING)`: on MySQL, adding a status or event type (needed for C1 to C3) would be refused on an existing database unless they are first mapped as text (the same fix as Scholarship, Maintenance and Asset Allocation). |
| O3 | In-memory login throttling and `sessionStorage` JWT (documented, unchanged). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos** on the sign-in page and as banners (6 images). The queue banner pushes the work down by about a quarter of a laptop screen. | `public/hero`, `public/banner` |
| F2 | **Tap targets** under 44 px: 70 on the queue (59 on a phone), 10 on the customer list, 4 on every other page. | measured |
| F3 | **Contrast:** 3 failures on the queue in dark mode (none in light). | axe, WCAG 2.2 AA |
| F4 | **Demo passwords are in the production bundle** (`config.demoAccounts`, with no development guard). | `config.ts`, `LoginPage.tsx` |
| F5 | No front-end tests and no browser tests. | |

Passes: no console errors, no sideways scrolling at 1440, 768 or 390 px, and no light-mode accessibility violations on the pages measured.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Targets by priority (C4)? | First response: urgent 2 h, high 8 h, medium 24 h, low 48 h. Resolution: urgent 24 h, high 3 days, medium 5 days, low 10 days. Overdue is flagged and filterable. |
| Q2 | What may the customer do (C1, C2)? | Reply while it is open or in progress; withdraw while open; once resolved, confirm it (closes it) or reopen it with a reason within 7 days. An agent may close a resolved complaint only after those 7 days, or with a stated reason. Nothing closes by itself. |
| Q3 | A "waiting for the customer" state, which pauses the resolution clock? | Yes: `WAITING_ON_CUSTOMER`; a customer reply returns it to in progress |
| Q4 | Agent notes (C5)? | Replies the customer sees, and internal notes they never see |
| Q5 | Agents changing priority and category (C6)? | Yes, with the change recorded in the timeline |
| Q6 | Duplicates (C7)? | Show the customer their own similar open complaint before filing; do not block |
| Q7 | Reopening (C3)? | Keep earlier resolutions in the timeline, clear the current one and the rating, and let the customer rate the new resolution |
| Q8 | Resolving another agent's complaint (C8)? | Allowed after an explicit confirmation; the resolver is recorded |
| Q9 | Stock photos (F1)? | Remove them |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`; targets and overdue; customer reply, withdraw, confirm and reopen; waiting state; agent replies, internal notes, priority and category changes; duplicate lookup; paging, filtering, search and statistics in SQL. All changes keep the existing row lock; tests include parallel cases (customer reopen against agent close, reply against resolve). The existing tests stay, adjusted only where a rule changes; the Postman collection gets a new folder.

**Phase 2, front end.** New design without stock photos; queue with tabs and counts, filters, sort and paging (table on wide screens, cards on a phone); a conversation-style complaint page; customer actions; statistics with overdue figures; 44 px targets, contrast fix, no demo passwords in production; unit and Playwright tests (both roles, four widths, axe in light and dark, keyboard).

**Phase 3.** README, completion report with before and after, screenshots, secret scan, local commit (no push).

**Risks.** Closing becomes restricted (Q2), which changes existing behaviour and some tests. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q9, or "use the proposed defaults") before changing any file.
