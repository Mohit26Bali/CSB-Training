# Asset Allocation System

IT keeps a register of laptops, monitors, phones and other equipment, hands each item to one employee at a time, and checks it back in when the employee raises a return request. Every asset keeps its full assignment history. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `asset_allocation` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8115)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5115)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5115>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `assetadmin` | `admin123` | ASSET_ADMIN |
| `it.desk` | `admin123` | ASSET_ADMIN |
| `aarav.sharma` (holds a MacBook Pro and a monitor, has asked to return a headset, once returned a Dell laptop) | `employee123` | EMPLOYEE |
| `diya.patel`, `rohan.mehta`, … (30 employees) | `employee123` | EMPLOYEE |

## Features

- **Asset admin:** a register with status tabs and counts, search (tag, serial, name, holder), category filter, sorting and paging; a drawer per asset showing who has had it and a change log (who changed what, from what to what); assign, check in, transfer, change the due date, cancel a mistaken hand-over, send to repair, retire, mark lost and found.
- **People:** who holds what, marking someone as having left, a view of leavers still holding equipment, and "ask for it all back".
- **Employee:** the equipment they hold with due dates, a return request with a note (and withdrawing it), and a history of what they no longer hold.

## Business rules

| Rule | Result |
|---|---|
| Only AVAILABLE assets can be assigned; an asset cannot be held by two employees (the message says who has it) | `409` |
| An asset in POOR condition is handed out only after confirming (`allowPoor`) | `409` until confirmed |
| Assets go only to active employees; one employee holds at most 5; the due date is after today and at most 366 days ahead | `400` |
| Only the holder asks to return, and may withdraw the request until it is checked in | `403` / `409` |
| An admin can check an asset in with or without a request; the condition is required; it can go straight to repair | status change |
| A hand-over can be cancelled within 24 hours while no return is requested; a held asset can be transferred in one step | `400` / `409` |
| A lost or stolen asset ends its assignment as LOST and frees the holder's allowance; it can be marked found, or retired | `409` for other moves |
| The asset tag (like LT-1001) and serial number are unique, whatever the letter case | `400` field errors |
| AVAILABLE and IN_REPAIR can be swapped; either can be retired for good; held assets must come back first | `400` / `409` |
| A retired asset is read-only; the purchase date cannot be in the future; the price cannot be negative | `400` |

**Concurrency:** every change to an asset takes that asset's row lock first (and, when a person is involved, the employee's row second), under `READ_COMMITTED`. Parallel tests cover two admins assigning one asset, the five-asset limit, transfer against check-in, and lost against check-in.

**Enums are stored as text.** On MySQL, Hibernate creates a plain enum field as a native `ENUM` column and never alters it, so a new value (this release adds `LOST`, `CANCELLED` and `TRANSFERRED`) would be refused on an existing database. The entities map every enum as `varchar`, and `SchemaUpgrade` converts old native-enum columns once, on start. It does nothing on a new database. **Check it on a copy of your real database before relying on it**: it could only be tested here against H2.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take optional `page` (from 0) and `size` (1 to 100); without them everything is returned.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | Is the app up |
| POST | /api/auth/login, /api/auth/register | public | Log in; create an employee account |
| GET | /api/auth/me, /api/assets/meta | any | Current user; categories and conditions |
| GET | /api/my/assets, /api/my/history | EMPLOYEE | Held now; no longer held |
| POST | /api/my/assignments/{id}/return, /withdraw | EMPLOYEE | Ask to return; take the request back |
| GET | /api/admin/assets?status=&category=&search=&sort= | ASSET_ADMIN | The register |
| GET | /api/admin/assets/counts, /{id} | ASSET_ADMIN | Counts per status; one asset |
| POST, PUT | /api/admin/assets, /{id}, /{id}/status | ASSET_ADMIN | Register, edit, repair and retire |
| POST | /api/admin/assets/{id}/assign, /lost, /found | ASSET_ADMIN | Hand out; lost; found |
| GET | /api/admin/assets/{id}/history, /events | ASSET_ADMIN | Every assignment; the change log |
| GET | /api/admin/assignments?status=&overdue=&search= | ASSET_ADMIN | Return requests first, then longest waiting |
| PUT | /api/admin/assignments/{id}/accept `{condition, note?, sendToRepair?}` | ASSET_ADMIN | Check in |
| POST, PUT | /api/admin/assignments/{id}/transfer, /cancel, /due | ASSET_ADMIN | Transfer, cancel, change due date |
| GET | /api/admin/employees?view=active\|leavers\|former&search= | ASSET_ADMIN | People and what they hold |
| PUT, POST | /api/admin/employees/{id}/active?value=, /collect | ASSET_ADMIN | Left or back; ask for everything back |
| GET | /api/admin/dashboard | ASSET_ADMIN | Counts, value, breakdowns, oldest requests |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5115) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/asset
├── config        SecurityConfig (JWT filter chain, CORS), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    AuthController, EmployeeController, AdminController
├── service       AssetService (register, assigning, returns, history, dashboard), AuthService, LoginAttemptService
├── repo          UserRepository (row lock), AssetRepository (row lock), AssignmentRepository
├── entity        User, Asset, Assignment, AssetEvent, Role, AssetCategory, AssetCondition, AssetStatus, AssignmentStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav, demo accounts)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Lists are filtered, searched, sorted and counted in SQL. Tables are created by Hibernate: `users`, `assets` (unique tag and serial, condition, status) and `assignments` (asset and employee FKs, due date, condition out and in, return request, who handed over and who received).

## Tests

```bash
cd backend
./mvnw test        # 52 tests on in-memory H2 (no MySQL needed)

cd frontend
npm test           # 9 unit tests
npm run build      # type-check and production build
npm run e2e        # 34 browser tests in Edge/Chrome: both roles' workflows, 4 screen sizes, axe WCAG 2.2 AA in light and dark, 44 px targets, keyboard
```

`npm run e2e` starts its own backend on port 8115 (in-memory H2 with the demo data, no MySQL and no real credentials) and Vite on 5115, so both ports must be free. `SHOTS=1 npx playwright test screenshots` refreshes `docs/review/evidence/after-*.png`.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Asset.postman_collection.json
```

It runs 85 requests (136 assertions): the original 62 (one changed, because an admin may now check in without a request) and folder 9 for the new behaviour.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data), `APP_TIMEZONE` (default `Asia/Kolkata`: every date and "overdue" follows it). `app.loan.max-days` and `app.cancel-window-hours` are in `application.properties`. Every response carries an `X-Request-Id`, which is also on every log line.

## Look and feel

No stock photos: categories have drawn icons, and the type and colour (petrol, Space Grotesk and IBM Plex Sans, both self-hosted) carry the design in light and dark mode. Controls are at least 44 px, dialogs trap focus and return it, and the register is a table on wide screens and cards on a phone. Demo passwords are only compiled into development builds. (`images*.json` and `../tools/fetch_images.py` are left from the earlier photo version; nothing uses them.)

## Known limitations

- No bulk import, barcode scanning or depreciation.
- The dashboard and a single asset are quick; the register search uses `LIKE` over several columns and would want a search index for very large estates.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
