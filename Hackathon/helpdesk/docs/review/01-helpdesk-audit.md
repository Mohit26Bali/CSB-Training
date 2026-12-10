# Help Desk: audit (Stages 1 to 4)

Read-only. No project file was changed (`git status` shows only this new `docs/review/` folder). The backend ran on a throwaway in-memory H2 database with the project's demo data (no MySQL, no real credentials). Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `SUPPORT_AGENT` |
| Entities | `User`, `Ticket` (title, description, category, priority, status, requester, assignee, due, resolved and closed times, resolution), `TicketComment` (with internal flag) |
| Flow | an employee raises (OPEN); an agent starts (IN_PROGRESS), resolves with a note (RESOLVED), closes (CLOSED); resolved can go back; closed is final |
| Already there | SLA hours by priority with on track, at risk, breached, met and missed; comments both ways; internal notes hidden from employees |
| Tests | 28 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; row lock on every change, and it holds: 15 of 15 parallel resolves had exactly one winner; resolution note mandatory; employees only see their own tickets; role checks; field validation; closed tickets refuse comments |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **The employee has no say after raising a ticket** beyond comments: no cancel, no "that fixed it", no "still broken". | `/cancel`, `/confirm`, `/reopen` return 404 |
| C2 | **A comment saying "still broken" on a resolved ticket changes nothing.** It stays RESOLVED, outside the active queue, where no one will see it; an agent can then close it, and closed is final. | comment 201, status stayed RESOLVED; close immediately: 200 |
| C3 | **A reopened ticket keeps its old deadline and old resolution.** The SLA does not restart, so a ticket reopened after its due time is breached at once, and the previous "fixed" text still shows. | resolution still returned after reopening; `moveTo` never resets `dueAt` or `resolution` |
| C4 | **No waiting state.** While support waits for the employee to answer, the SLA clock keeps running against the agent. | `status: WAITING` is refused |
| C5 | **Priority is whatever the employee picked.** An agent cannot correct it, so anyone can claim CRITICAL (4 hours). | `PUT .../priority` 404 |
| C6 | **No history.** Who assigned, started, resolved or reopened is not recorded, and a note sent with "start work" is accepted and thrown away. | no events; the employee's thread was empty after starting with a note |
| C7 | **Duplicates are accepted without a word.** | same ticket twice: 201, 201 |
| C8 | **No attachments**: no screenshot or log can be added, which is normal for technical issues. | 404 |
| C9 | SLA hours are counted around the clock and from the server's clock with no time zone: a ticket raised on Friday evening breaches over the weekend. | `createdAt.plusHours`, `LocalDateTime.now()` |
| C10 | Any agent can resolve a colleague's ticket without being asked. | 200 |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: `size=2` returned all 36. The queue is 3,332 px tall on a tablet, the employee list 4,699 px on a phone. |
| S2 | Every queue, list, dashboard and agent list loads all tickets (and all comment rows) and filters in Java. |

### Operations and security

| # | Finding |
|---|---|
| O1 | No health endpoint, no `X-Request-Id`. |
| O2 | Enum columns are native `ENUM`s on MySQL; adding a status (needed for C1 and C4) would be refused on an existing database unless mapped as text first, as in the other projects. |
| O3 | In-memory login throttling and `sessionStorage` JWT (unchanged). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos** on sign-in and as banners (6 images). | `public/hero`, `public/banner` |
| F2 | **Tap targets** under 44 px: 75 on the queue, 10 on the employee list, 9 on a ticket. | measured |
| F3 | **Contrast:** 3 failures on the ticket page. | axe, WCAG 2.2 AA |
| F4 | **Demo passwords are in the production bundle.** | `config.ts` |
| F5 | No front-end or browser tests. | |

Passes: no console errors, no sideways scrolling at 1440, 768 or 390 px.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Employee controls (C1, C2)? | Cancel while open; on a resolved ticket confirm (closes it) or reopen with a reason within 5 days; a comment on a resolved ticket does not reopen it, but the page asks "is it still broken?". An agent may close before the 5 days only with a reason. |
| Q2 | Reopening (C3)? | New SLA deadline from the reopen time; clear the old resolution (kept in history) |
| Q3 | Waiting state (C4)? | `WAITING_ON_EMPLOYEE` pauses the SLA; their reply resumes it |
| Q4 | Priority and category (C5)? | Agents can change them, recorded; the deadline moves with the priority |
| Q5 | History (C6)? | Every change and note recorded with who and when, shown in the conversation |
| Q6 | Duplicates (C7)? | Show the employee their own open tickets in the same category before raising |
| Q7 | Attachments (C8)? | PNG, JPEG, PDF or plain text up to 5 MB, up to 3 per ticket, checked by content, visible to the owner and agents |
| Q8 | Business hours (C9)? | Keep SLA around the clock for critical; count high, medium and low only Monday to Friday, 09:00 to 18:00; configured time zone |
| Q9 | A colleague's ticket (C10)? | Resolving it needs a confirmation |
| Q10 | Photos (F1)? | Remove them |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`; history; employee cancel, confirm and reopen; waiting state; priority changes; business-hours deadlines; attachments; duplicate lookup; paging, filtering and counts in SQL. Existing locking stays; new parallel tests cover reopen against close and reply against resolve.

**Phase 2, front end.** New design without photos; paged queue with tabs and counts; conversation view with history and attachments; employee actions; 44 px targets, contrast fixed, no demo passwords in production; unit and Playwright tests.

**Phase 3.** README, completion report, screenshots, secret scan, local commit (no push).

**Risks.** Q8 changes when tickets count as breached, so demo figures and some tests change. Q1 restricts closing. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q10, or "use the proposed defaults") before changing any file.
