# Smart Employee Expense Management System

Employees submit business expenses; managers review them and approve or reject (a rejection needs a reason).
Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `expense_management` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8111)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5111)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5111>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `manager` | `manager123` | MANAGER |
| `neha.kapoor` | `manager123` | MANAGER |
| `aarav.sharma`, `diya.patel`, `rohan.mehta`, `ananya.iyer`, … (12 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** claim an expense with its receipt, correct or withdraw it while it is open, fix one a manager returns, and follow it to payment with its history.
- **Manager:** a review queue with receipts, approve, reject or return for changes, give the second approval on large claims, mark approved claims paid with a reference, export a CSV for accounts, and a dashboard. Managers can claim too; another manager decides.

## Business rules

| Rule | Result |
|---|---|
| Amount above zero, at most ₹5,00,000, two decimals; date not in the future and not older than 90 days | `400` field errors |
| A receipt (PDF, PNG or JPEG, up to 5 MB, checked by content) is needed from ₹500 before approval; the web form asks for it when you submit | `409` on approval |
| The same date, category and amount again needs a confirmation (`allowDuplicate`), and is marked for the manager | `409` until confirmed |
| Above ₹50,000 two different managers must approve | `403` for the same one twice |
| Nobody decides or pays their own claim | `403` |
| Edit or withdraw only while pending or returned; rejection is final | `409` |
| Payment covers approved claims only, all or none, with a reference | `409` / `400` |

The amounts and the age limit are `app.expense.*` in `application.properties`. Every change to a claim locks its row, under `READ_COMMITTED`.

**Enums are stored as text.** On MySQL, Hibernate creates a plain enum field as a native `ENUM` column and never alters it, so the new statuses would be refused on an existing database. `SchemaUpgrade` converts old columns once, on start. **Check it on a copy of your real database first**: it could only be tested here against H2.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take optional `page` (from 0) and `size` (1 to 100).

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | `/api/health` | public | Is the app up |
| POST | `/api/auth/login`, `/api/auth/register` | public | Log in; create an employee account |
| GET | `/api/expenses/categories`, `/my`, `/my/summary` | any | Categories; own claims and totals |
| POST, PUT | `/api/expenses`, `/{id}`, `/{id}/withdraw` | any | Claim, correct, withdraw |
| PUT, GET | `/api/expenses/{id}/receipt` | owner | Send the file as the request body; download it |
| GET | `/api/expenses/{id}/history` | owner | What happened to it |
| GET | `/api/manager/expenses`, `/{id}/receipt`, `/{id}/history` | MANAGER | All claims, receipts, history |
| PUT | `/api/manager/expenses/{id}/approve`, `/reject`, `/return` | MANAGER | Decide or return |
| POST | `/api/manager/payments` `{ids, reference}` | MANAGER | Mark as paid |
| GET | `/api/manager/expenses/export?from=&to=`, `/api/manager/dashboard` | MANAGER | CSV; overview |

Errors share one shape, with each bad field listed.

## Architecture

```
React (5111) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/expense
├── config        SecurityConfig (JWT filter chain, CORS), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    AuthController, ExpenseController (employee), ManagerExpenseController
├── service       ExpenseService (all business rules), AuthService, LoginAttemptService
├── repo          UserRepository, ExpenseRepository (row-locking query)
├── entity        User, Expense, Role, ExpenseStatus, ExpenseCategory
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages/{employee,manager}
```

Tables: `users` (unique username, BCrypt password, role, enabled) and `expenses` (employee FK, date, category, amount
`DECIMAL(12,2)`, description, status, submitted/decided timestamps, `decided_by`, `rejection_reason`), created by Hibernate.

## Tests

```bash
cd backend
./mvnw test        # 43 tests on in-memory H2 (no MySQL needed)

cd frontend
npm test           # 5 unit tests
npm run e2e        # 32 browser tests in Edge/Chrome: both roles, 4 screen sizes, axe WCAG 2.2 AA in light and dark, 44 px targets, keyboard
```

`npm run e2e` starts its own backend on port 8111 (in-memory H2 with the demo data) and Vite on 5111. `SHOTS=1 npx playwright test screenshots` refreshes the pictures.

With the backend running, `postman collection run docs/postman/*.json` runs 55 requests (96 assertions).

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

## Look and feel

No photos: type and colour (terracotta, Space Grotesk and Plus Jakarta Sans, both self-hosted) carry the design in light and dark. Controls are at least 44 px and dialogs trap focus. Demo passwords are only compiled into development builds. (`images*.json` are left from the earlier photo version.)

## Known limitations

- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- Receipts are stored in the database and are not virus-scanned; a large organisation would use file storage and a scanner.
  large dataset would need database-side queries and paging.
- Managers cannot submit their own expenses (the spec gives only employees that action).
