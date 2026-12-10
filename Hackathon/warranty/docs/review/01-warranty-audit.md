# Warranty claims: audit (Stages 1 to 4)

Read-only. No project file was changed (only this `docs/review/` folder was added). The backend ran on a throwaway in-memory H2 database with the project's demo data (no MySQL, no real credentials). Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `CUSTOMER`, `SERVICE_AGENT` |
| Entities | `User`, `Product` (name, brand, category, serial number, purchase date, warranty months), `Claim` (issue, priority, status, decision, repair and completion fields) |
| Flow | PENDING, then APPROVED or REJECTED; APPROVED, IN_REPAIR, COMPLETED |
| Tests | 32 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; customers see only their own products and claims; role checks; one active claim per product, with parallel tests; rejection needs a reason; claim rows are locked |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **The warranty is whatever the customer says it is.** Purchase date and length are typed in, with no proof, and the agent's screen does not show the purchase date. | a product bought nearly 5 years ago with a self-chosen 60 months is "active" |
| C2 | **A serial number belongs to whoever types it first,** and no one can correct or remove a product, so the real owner is locked out for good. | second registration refused; `PUT` and `DELETE` 404 |
| C3 | The customer cannot withdraw a claim. | `/withdraw` 404 |
| C4 | **No way to talk.** An agent cannot ask for more information; the only options are approve or reject. | no messages |
| C5 | A rejected claim can be filed again at once, any number of times, and the agent is not told about the earlier ones. | 5 of 5 |
| C6 | Priority is whatever the customer picked; an agent cannot change it. | 404 |
| C7 | A claim can be completed with nothing said about what was done. | completed with no note |
| C8 | **No history.** Who started or completed a repair is not recorded. | no events |
| C9 | Customers are shown the agent's username as who decided. | `decidedBy: "agent"` |
| C10 | A serial number of punctuation only is accepted. | `---` returned 201 |
| C11 | Warranty expiry follows the server's clock with no time zone. | `LocalDate.now()` |

### Scale and operations

| # | Finding |
|---|---|
| S1 | **Nothing is paged:** `size=2` returned all 18. |
| S2 | The queue and the status counts load every claim and filter in Java. |
| O1 | No health endpoint, no `X-Request-Id`. |
| O2 | Enum columns are native `ENUM`s on MySQL; a new status (for C3 and C4) would be refused on an existing database unless mapped as text first. |
| O3 | In-memory login throttling and `sessionStorage` JWT (unchanged). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos:** sign-in, banners and one per product category (13 images). | `public/hero`, `public/banner`, `public/products` |
| F2 | **Tap targets** under 44 px: 17 on the queue, 12 on products, 10 on claims. | measured |
| F3 | **Contrast failures:** 5 on the queue, 2 on products, 1 in dark mode. | axe, WCAG 2.2 AA |
| F4 | **Demo passwords are in the production bundle.** | built and searched |
| F5 | Fonts are loaded from Google at run time. | `index.html` |
| F6 | No front-end or browser tests. | |

Passes: no console errors, no sideways scrolling at 1440, 768 or 390 px.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Proof of purchase (C1)? | The customer uploads a receipt (PDF, JPEG or PNG, up to 5 MB, checked by content); a claim cannot be approved without one |
| Q2 | Wrong date or length (C1)? | Agents can correct the purchase date and warranty months with a note; recorded |
| Q3 | Correcting a product (C2)? | The customer can edit or remove a product that has no claims. For a serial number someone else holds, agents can remove that product if it has no claims |
| Q4 | Withdrawing (C3)? | While the claim is pending or waiting for information |
| Q5 | Asking for information (C4)? | A `NEEDS_INFO` status: the agent asks, the customer's reply returns it to the queue; both can add messages on an open claim |
| Q6 | Filing again (C5)? | Allowed; agents see the earlier claims for the product |
| Q7 | Priority (C6)? | Agents can change it, recorded |
| Q8 | Completion (C7)? | Needs an outcome (repaired, replaced, no fault found) and a note |
| Q9 | History (C8, C9)? | Every step with who and when; customers see names, not usernames |
| Q10 | Photos (F1)? | Remove them all; product categories get drawn icons |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`; receipts; product edit and removal; withdraw; `NEEDS_INFO` and messages; priority and warranty corrections; outcomes; history; serial check; paging, filtering and counts in SQL.

**Phase 2, front end.** New design without photos; self-hosted fonts; paged lists with tabs and counts; a claim page with conversation and history; 44 px targets, contrast fixed, no demo passwords in production; unit and Playwright tests.

**Phase 3.** README, completion report, screenshots, secret scan, local commit (no push).

**Risks.** Q1 stops approval of claims that have no receipt, including existing pending ones. Q8 makes completion require more than today. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q10, or "use the proposed defaults") before changing any file.
