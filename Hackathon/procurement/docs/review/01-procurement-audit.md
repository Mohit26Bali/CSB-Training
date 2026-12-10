# Procurement: audit (Stages 1 to 4)

Read-only. No project file was changed (only this `docs/review/` folder was added). The backend ran on a throwaway in-memory H2 database with the project's demo data (no MySQL, no real credentials). Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `PROCUREMENT_MANAGER` |
| Entities | `User`, `PurchaseRequest` (item, category, quantity, estimated unit cost, justification, status, decision, order and delivery fields), `BudgetGate` |
| Flow | PENDING, then APPROVED or REJECTED; APPROVED, ORDERED, DELIVERED |
| Tests | 27 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; employees see only their own requests; role checks; rejection needs a reason; the monthly budget holds under parallel approvals (locked gate); approve against reject had exactly one winner in 10 of 10 tries |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **A fractional quantity is silently cut.** Asking for 1.5 is accepted as 1, against the rule "positive whole number". | `quantity: 1.5` returned 201 with `quantity: 1` |
| C2 | **An approved or ordered request can never be cancelled.** If the vendor cannot supply it, its money stays taken from the month's budget for good. | `/cancel` 404; reject of an approved request 409 |
| C3 | **Requests that can never be approved are accepted.** One item over the whole monthly budget, or a total of ₹99,999,99,99,90,000, goes into the queue. | both returned 201 |
| C4 | **Only the estimate is ever recorded.** The price actually paid cannot be entered, so the budget and dashboard show guesses. | no field |
| C5 | **The employee cannot withdraw or correct** a request, even while it is pending. | `/cancel`, `PUT` 404 |
| C6 | **No history.** Who ordered and who marked it delivered is not recorded. | no events |
| C7 | The employee cannot confirm that the item arrived; only a manager's word marks it delivered. | `/receive` 404 |
| C8 | A rejected request must be typed again from scratch; duplicates are accepted without a word. | same request twice: 201, 201 |
| C9 | The budget month follows the server's clock, with no time zone set. | `LocalDateTime.now()`, `YearMonth.now()` |

### Scale and operations

| # | Finding |
|---|---|
| S1 | **Nothing is paged:** `size=2` returned all 50. The review page is 8,678 px tall on a phone, the employee list 5,094 px. |
| S2 | Lists, summaries and the dashboard load every request and filter in Java. |
| O1 | No health endpoint, no `X-Request-Id`. |
| O2 | Enum columns are native `ENUM`s on MySQL; a new status (needed for C2 and C5) would be refused on an existing database unless mapped as text first. |
| O3 | In-memory login throttling and `sessionStorage` JWT (unchanged). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos** on sign-in and as banners (6 images). | `public/hero`, `public/banner` |
| F2 | **Tap targets** under 44 px: 58 on the review page, 12 on the employee list, 5 on the dashboard. | measured |
| F3 | **Contrast failures** on the review page (6), dashboard (3), employee list (1) and in dark mode. | axe, WCAG 2.2 AA |
| F4 | **Demo passwords are in the production bundle.** | built and searched |
| F5 | Fonts are loaded from Google at run time. | `index.html` |
| F6 | No front-end or browser tests. | |

Passes: no console errors, no sideways scrolling at 1440, 768 or 390 px.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | May an employee withdraw or edit (C5)? | Withdraw while pending; no editing (withdraw and raise again) |
| Q2 | Cancelling after approval (C2)? | A manager may cancel an approved or ordered request with a reason; the money returns to the budget. Delivered is final |
| Q3 | Actual price (C4)? | Enter the actual total when ordering (optional, defaults to the estimate); the budget uses it, and a higher price must still fit |
| Q4 | Amount limits (C3)? | Refuse a request whose total is more than one month's budget; refuse fractional quantities |
| Q5 | History (C6)? | Record every step with who, when and note; the employee sees their own |
| Q6 | Receipt (C7)? | The requester or a manager may mark an ordered request delivered |
| Q7 | After rejection (C8)? | "Raise again" opens a filled-in copy |
| Q8 | Duplicates (C8)? | Show the employee their unfinished requests in the same category before submitting; do not block |
| Q9 | Time zone (C9)? | Configured, default `Asia/Kolkata` |
| Q10 | Photos (F1)? | Remove them |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`; history; withdraw and cancel; actual price; amount and whole-number checks; one request by id; paging, filtering and totals in SQL. The budget gate stays; new parallel tests cover cancel against order and price changes against approval.

**Phase 2, front end.** New design without photos; self-hosted fonts; paged lists with tabs and counts; a request page with history and actions; 44 px targets, contrast fixed, no demo passwords in production; unit and Playwright tests.

**Phase 3.** README, completion report, screenshots, secret scan, local commit (no push).

**Risks.** Q4 refuses requests that are accepted today. Q3 changes what the budget figures mean. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q10, or "use the proposed defaults") before changing any file.
