# Expense Management: audit (Stages 1 to 4)

Read-only. No project file was changed (`git status` shows only this new `docs/review/` folder). The backend ran on a throwaway in-memory H2 database with the project's demo data (no MySQL, no real credentials). Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `MANAGER` |
| Entities | `User`, `Expense` (date, category, amount, description, status, submitted and decided times, who decided, rejection reason) |
| Flow | an employee submits (PENDING); a manager approves, or rejects with a reason; decisions are final |
| Tests | 26 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; a row lock on every decision, and it holds: in 15 of 15 parallel approve-against-reject races exactly one won; rejection needs a reason, which the employee sees; amount, date, category and length validation; employees only see their own claims; role checks; login throttling |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **No receipts.** A claim is only a number and a sentence, so a manager approves on trust. | no upload or attachment anywhere |
| C2 | **No amount limit of any kind.** A claim of 9,999,999,999.99 is accepted and distorts the dashboard; a claim of 5,00,000 is approved by one manager with one click. There are no per-category limits and no second approval. | both returned 201; approval 200 |
| C3 | **No age limit.** A ten-year-old expense can be claimed. | 201 |
| C4 | **Duplicates are accepted without a word.** The same taxi fare can be claimed any number of times. | identical claim: 201, 201, 201 |
| C5 | **The employee cannot fix or withdraw a claim.** A typo in the amount can only be rejected by a manager and typed again. | `PUT`, `DELETE` return 404 |
| C6 | **Rejection is a dead end** and the manager cannot ask a question: no "needs information", no resubmit. | no endpoint |
| C7 | **The flow stops at approval.** Nothing records that money was paid, so nobody can answer "have I been reimbursed?". | no paid status |
| C8 | **Managers cannot claim expenses at all** (403), so the "cannot decide your own" rule never applies and managers have no route. | manager submit: 403 |
| C9 | **No history.** Only the final decision is kept. | no events |
| C10 | **No export** for payroll or accounting. | 404 |
| C11 | Times come from the server's clock with no configured time zone; "not in the future" depends on the machine. | `LocalDate.now()` |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: `size=2` returned all 42. The employee's list is 6,159 px tall on a phone and the review page 4,848 px on a tablet. |
| S2 | Every list, summary and dashboard loads whole tables and filters or adds them up in Java. |

### Operations and security

| # | Finding |
|---|---|
| O1 | No health endpoint, no `X-Request-Id`. |
| O2 | Enum columns are native `ENUM`s on MySQL; adding a status (needed for C5 to C7) would be refused on an existing database unless mapped as text first, as in the other projects. |
| O3 | In-memory login throttling and `sessionStorage` JWT (unchanged, documented). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos** on sign-in and as page banners (6 images). | `public/hero`, `public/banner` |
| F2 | **Contrast failures:** 7 on the dashboard, 3 on review (light), 1 in dark mode. | axe, WCAG 2.2 AA |
| F3 | **Tap targets** under 44 px: 38 on review, 10 on the employee's list, 5 on the dashboard. | measured |
| F4 | **Demo passwords are in the production bundle** (`config.demoAccounts`). | `config.ts` |
| F5 | No front-end or browser tests. | |

Passes: no console errors and no sideways scrolling at 1440, 768 or 390 px.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Receipts (C1)? | Upload JPG, PNG or PDF up to 5 MB, checked by content, stored in the database, visible only to the owner and managers. Required at or above ₹500. |
| Q2 | Limits (C2)? | Hard cap ₹5,00,000 per claim. Claims above ₹50,000 need a second manager's approval. |
| Q3 | Claim age (C3)? | No older than 90 days |
| Q4 | Duplicates (C4)? | Warn on the same date, category and amount; allow after confirming; show managers a "possible duplicate" mark |
| Q5 | Fix and withdraw (C5)? | Employees may edit or withdraw while pending |
| Q6 | Questions (C6)? | A manager can "return for changes" with a note; the employee edits and resubmits. Rejected stays final. |
| Q7 | Payment (C7)? | A manager marks approved claims as paid with a reference, singly or several at once |
| Q8 | Managers' own claims (C8)? | Managers can submit; another manager must decide |
| Q9 | Export (C10)? | CSV of approved and paid claims by date range |
| Q10 | Photos (F1)? | Remove them |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`; receipts; limits, age and duplicate rules; edit, withdraw, return and resubmit; second approval; paid; history; CSV export; paging, filters and totals in SQL. Existing locking stays; new parallel tests cover double approval and withdraw against approve.

**Phase 2, front end.** New design without photos; paged lists; claim form with receipt upload and duplicate warning; review queue with receipt preview; payment batch; 44 px targets, contrast fixed, no demo passwords in production; unit and Playwright tests.

**Phase 3.** README, completion report, screenshots, secret scan, local commit (no push).

**Risks.** Q1 (receipt required) and Q2 and Q3 change which claims are accepted, so some existing tests and Postman steps will need updating. Files stored in the database grow it; a larger system would use object storage. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q10, or "use the proposed defaults") before changing any file.
