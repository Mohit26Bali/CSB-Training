# Product Warranty Claim System

Customers register what they have bought and raise warranty claims; service agents review the claims, approve or reject them, and move approved claims through repair to completion. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `warranty_claims` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8107)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5107)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5107>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `agent` | `agent123` | SERVICE_AGENT |
| `sunil.agarwal` | `agent123` | SERVICE_AGENT |
| `aarav.sharma`, `diya.patel`, `rohan.mehta`, `ananya.iyer`, … (10 customers) | `customer123` | CUSTOMER |

## Features

- **Customer:** register products and upload the receipt; see how long each is covered; edit or remove a product with no claims; file claims, answer questions, withdraw, and follow each claim's history.
- **Service agent:** a paged queue with counts, priority filter and search; ask for information; approve, reject, start repair and complete with an outcome; correct priority and warranty details; see other claims for the same product; free a serial number registered by mistake.
- Light and dark mode, phone to desktop, keyboard friendly, checked with axe against WCAG 2.2 AA.

## Business rules

| Rule | Result |
|---|---|
| Only a product still under warranty (last day included) can be claimed | `400`, with the expiry date |
| One open claim per product (pending, needs information, approved or in repair) | `409` |
| A claim cannot be approved without a receipt (PDF, JPEG or PNG up to 5 MB, recognised by content) | `409` |
| The receipt cannot be changed once a claim on the product has been approved | `409` |
| PENDING ⇄ NEEDS_INFO (a customer reply returns it); PENDING → APPROVED → IN_REPAIR → COMPLETED; REJECTED or WITHDRAWN only before a decision | `409` |
| Rejecting, asking and correcting the warranty need text; completing needs an outcome and a note | `400` with a field error |
| Serial numbers are unique ignoring case and need at least 3 letters or digits | `400` |
| A product with claims cannot be edited or removed | `409` |
| Purchase date is not in the future or over 10 years old; warranty 1 to 60 months | `400` |
| Customers see only their own products and claims; only agents decide | `404` / `403` |

**Concurrency:** filing a claim locks the product row, and every change to a claim locks the claim row, so a double click cannot make two claims and two people cannot both decide one. The tests run these in parallel.

**Warranty end** = purchase date + warranty months, in the `app.timezone` zone. A claim's number (WC-1042) is its id plus 1000.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take `page` (from 0) and `size`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | Is the service up |
| POST | /api/auth/login, /api/auth/register | public | Token; new accounts are always customers |
| GET | /api/auth/me | any | Current user |
| GET | /api/products/categories | any | Categories |
| GET, POST | /api/products/my?search=, /api/products | CUSTOMER | Own products; register |
| PUT, DELETE | /api/products/{id} | owner | Edit or remove (no claims) |
| POST, GET | /api/products/{id}/receipt | owner | Upload as the raw request body; download |
| POST | /api/claims | CUSTOMER | `{productId, issueDescription, priority?}` |
| GET | /api/claims/my?status=&search=, /my/summary | CUSTOMER | Own claims; counts |
| GET | /api/claims/{id} | owner | Claim and history |
| POST | /api/claims/{id}/messages, /withdraw | owner | `{text}`; `{reason?}` |
| GET | /api/agent/claims?status=&priority=&search= | SERVICE_AGENT | The queue |
| GET | /api/agent/claims/{id}, /api/agent/summary | SERVICE_AGENT | Claim, history and earlier claims; counts |
| PUT | /api/agent/claims/{id}/approve, /start-repair | SERVICE_AGENT | Move the claim on |
| PUT | /api/agent/claims/{id}/reject, /request-info | SERVICE_AGENT | `{reason}`; `{text}` |
| PUT | /api/agent/claims/{id}/complete | SERVICE_AGENT | `{outcome, resolutionNote}` |
| PUT | /api/agent/claims/{id}/priority, /warranty | SERVICE_AGENT | `{priority}`; `{purchaseDate, warrantyMonths, note}` |
| POST | /api/agent/claims/{id}/messages | SERVICE_AGENT | `{text}` |
| GET, DELETE | /api/agent/products?serial=, /api/agent/products/{id} | SERVICE_AGENT | Who holds a serial; remove it (no claims) |
| GET | /api/agent/products/{id}/receipt | SERVICE_AGENT | The receipt |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5107) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/warranty
├── config        security, clock, schema upgrade, history backfill, demo data
├── security      JWT service and filter, request ids, JSON 401/403 handlers
├── controller    auth, customer (products and claims), agent, health
├── service       ProductService (products, receipts), ClaimService (claim rules, history), AuthService, LoginAttemptService
├── repo          Spring Data repositories (row locks, paged queries, counts)
├── entity        User, Product, ReceiptFile, Claim, ClaimEvent and the enums
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · devAccounts.ts (development only)
```

Controllers handle HTTP only, services hold the business rules, repositories filter, page and count in the database. Hibernate creates the tables. On an existing MySQL database, old native `ENUM` columns are converted to text once at startup (**try this on a copy first**), and older claims get a basic history.

## Tests

```bash
cd backend && ./mvnw test      # 45 tests on in-memory H2: warranty rules, receipts, workflow, roles, parallel changes
cd frontend && npm test        # unit tests
cd frontend && npm run e2e     # browser tests; starts its own H2 backend (ports 8107 and 5107 must be free), uses installed Edge
```

The browser tests cover both roles, four screen widths, keyboard use and axe (light and dark).

API walkthrough with the Postman CLI (backend must be running; the run is repeatable): 67 requests, 112 assertions.

```bash
postman collection run docs/postman/Warranty.postman_collection.json
```

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data), `APP_TIMEZONE` (default `Asia/Kolkata`).

## Known limitations

- Receipts are stored in the database and are not virus-scanned or read automatically: an agent checks them.
- No extended warranties, notifications or email.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
