# Simple Procurement Request System

Employees request office items and software; procurement managers approve or reject within a monthly budget, then mark approved requests as ordered and delivered. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `procurement_requests` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8119)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5119)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5119>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `procurement` | `manager123` | PROCUREMENT_MANAGER |
| `kiran.shah` | `manager123` | PROCUREMENT_MANAGER |
| `aarav.sharma`, `diya.patel`, `rohan.mehta`, `ananya.iyer`, … (12 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** ask for something (item, category, quantity, cost of one, reason) with a live total and a notice about your unfinished requests in the same category; tabs, search and pages over your own requests; a request page with its history; withdraw while pending, confirm that it arrived, or raise a closed one again.
- **Procurement manager:** a paged review list with counts, search and category filter; approve, reject, mark ordered with the price actually paid, mark delivered, or cancel; a dashboard of this month's budget, what is waiting, and spend by category.
- Light and dark mode, phone to desktop, keyboard friendly, checked with axe against WCAG 2.2 AA.

## Business rules

| Rule | Result |
|---|---|
| Quantity is a whole number from 1 to 10,000; 1.5 is refused | `400` with a field error |
| Cost is above zero with at most 2 decimals, and the total fits within one month's budget | `400` with a field error |
| PENDING → APPROVED or REJECTED; APPROVED → ORDERED → DELIVERED | `409` for anything else |
| The requester may withdraw a pending request | `409` once decided |
| A manager may cancel an approved or ordered request; the money returns to the budget | `409` otherwise |
| Rejecting and cancelling need a reason | `400` with a field error |
| Approving is refused if the month's budget would be exceeded | `409`, the message names what is left |
| The price paid may be entered when ordering; it replaces the estimate, and a higher price must still fit | `409` |
| The requester or a manager marks an ordered request delivered | |
| Employees see only their own requests; a manager cannot decide their own | `404` / `403` |

**Concurrency:** approving and ordering first lock a single-row "budget gate", then the request row, so two actions can never both take the last of the budget, and two people cannot move the same request. The tests run these in parallel.

The cost entered is **per unit**. Spend counts in the month a request was approved, in the `app.timezone` zone. The monthly limit defaults to ₹500,000 (`MONTHLY_BUDGET`). A request's number (PR-1042) is its id plus 1000.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take `page` (from 0) and `size`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | Is the service up |
| POST | /api/auth/login, /api/auth/register | public | Token; new accounts are always employees |
| GET | /api/auth/me | any | Current user |
| GET | /api/requests/categories | any | Categories |
| POST | /api/requests | EMPLOYEE | Create `{itemName, category, quantity, estimatedUnitCost, justification}` |
| GET | /api/requests/my?status=&category=&search= | EMPLOYEE | Own requests, newest first |
| GET | /api/requests/my/summary | EMPLOYEE | Count and total per status |
| GET | /api/requests/similar?category= | EMPLOYEE | Own unfinished requests in a category |
| GET | /api/requests/{id} | owner | Request and history |
| POST | /api/requests/{id}/withdraw, /received | owner | `{reason?}` to withdraw; confirm receipt |
| GET | /api/manager/requests?status=&category=&search= | PROCUREMENT_MANAGER | All requests |
| GET | /api/manager/requests/{id} | PROCUREMENT_MANAGER | Request and history |
| PUT | /api/manager/requests/{id}/approve, /deliver | PROCUREMENT_MANAGER | Move the request on |
| PUT | /api/manager/requests/{id}/reject, /cancel | PROCUREMENT_MANAGER | `{reason}` |
| PUT | /api/manager/requests/{id}/order | PROCUREMENT_MANAGER | `{orderReference?, actualTotal?}` |
| GET | /api/manager/dashboard | PROCUREMENT_MANAGER | Budget, status totals, spend by category |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5119) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/procurement
├── config        security, clock, schema upgrade, history backfill, demo data
├── security      JWT service and filter, request ids, JSON 401/403 handlers
├── controller    auth, requests (employee), manager, health
├── service       ProcurementService (all rules), AuthService, LoginAttemptService
├── repo          Spring Data repositories (row and budget locks, paged queries, totals)
├── entity        User, PurchaseRequest, RequestEvent, BudgetGate and the enums
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · devAccounts.ts (development only)
```

Controllers handle HTTP only, services hold the business rules, repositories filter, page and total in the database. Hibernate creates the tables. On an existing MySQL database, old native `ENUM` columns are converted to text once at startup (**try this on a copy first**), and older requests get a basic history.

## Tests

```bash
cd backend && ./mvnw test      # 42 tests on in-memory H2: rules, roles, budget, parallel changes
cd frontend && npm test        # unit tests
cd frontend && npm run e2e     # browser tests; starts its own H2 backend (ports 8119 and 5119 must be free), uses installed Edge
```

The browser tests cover both roles, four screen widths, keyboard use and axe (light and dark).

API walkthrough with the Postman CLI (backend must be running; the run is repeatable): 59 requests, 96 assertions.

```bash
postman collection run docs/postman/Procurement.postman_collection.json
```

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data), `MONTHLY_BUDGET`, `APP_TIMEZONE` (default `Asia/Kolkata`).

## Known limitations

- One company-wide monthly budget; there are no per-department budgets.
- No partial deliveries, vendors or email notifications.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
