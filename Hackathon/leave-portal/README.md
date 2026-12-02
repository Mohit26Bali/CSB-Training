# Leave Request and Approval Portal

Employees apply for leave and see their balance; managers approve or reject requests. Approved leave updates the balance. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `leave_portal` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8112)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5112)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5112>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `manager` | `manager123` | MANAGER |
| `neha.kapoor` | `manager123` | MANAGER |
| `aarav.sharma`, `diya.patel`, `rohan.mehta`, `ananya.iyer`, … (10 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** see the balance for last, this or next year for annual, sick and casual leave (and unpaid, which has no limit), including days already requested; request leave with a live working-day count against the balance of the chosen year; follow upcoming leave and history; cancel a pending request, or approved leave that has not started yet.
- **Manager:** review queue that shows, beside each pending request, the days left and **who else is away** on those dates; approve (one or several at once) or reject with an optional message; search and filter by type; a count of waiting requests in the menu; a team calendar (month grid, or a day list on a phone). Managers take leave too (another manager decides it).
- Different leave types, calendar view and search/filter (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| End date cannot be before the start date | `400` with a field error |
| Leave days must be positive: Saturday and Sunday are not counted, so a weekend-only range is refused | `400` with a field error |
| Leave can be requested from last year to next year only | `400` with a field error |
| Leave must start and end in the same calendar year | `400` with a field error |
| Not enough balance (pending requests count against it too) | `400` |
| Overlapping pending or approved leave for the same employee is prevented, at request time and again at approval | `409` |
| Approving deducts the days from the balance; cancelling approved future leave returns them | balance stays correct |
| An employee cannot approve or reject their own request (managers' own requests need another manager) | `403` |
| Only managers can decide requests; a decided request cannot be decided again | `403` / `409` |
| Leave that has already started cannot be cancelled | `400` |

**Concurrency:** every request, approval and cancellation for one employee first locks that employee's balance rows (then the request row), under `READ_COMMITTED`. Two managers deciding the same request, or five overlapping requests submitted at once, cannot both succeed. The tests check this with parallel threads.

Working days are Monday to Friday; public holidays are not modelled.

## API

All endpoints except login and register need `Authorization: Bearer <token>`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/leave/types | any | Leave types |
| GET | /api/leave/balance?year= | any | Own balance per type (this year, or last/next year) |
| POST | /api/leave | any | Request leave `{leaveType, startDate, endDate, reason}` |
| GET | /api/leave/my?status=&type=&page=&size= | any | Own requests, latest dates first. `page` (from 0) and `size` (1 to 100) are optional; without them every match is returned |
| DELETE | /api/leave/{id} | any | Cancel own pending, or approved-and-not-started, leave |
| GET | /api/manager/leave?status=&type=&search=&page=&size= | MANAGER | All requests, newest first. Pending ones carry `review`: days left, days left after, and who else is away |
| GET | /api/manager/leave/summary | MANAGER | `{"pending": n}`: requests this manager could decide |
| GET | /api/health | public | `{"status":"UP"}` |
| PUT | /api/manager/leave/{id}/approve | MANAGER | Approve, optional `{note}` |
| PUT | /api/manager/leave/{id}/reject | MANAGER | Reject, optional `{note}` |
| GET | /api/manager/leave/calendar?month=2026-10 | MANAGER | Approved leave in a month |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5112) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/leave
├── config        SecurityConfig (JWT filter chain, CORS), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    AuthController, LeaveController (everyone), ManagerLeaveController
├── service       LeaveService (all rules), AuthService, LoginAttemptService
├── repo          UserRepository, LeaveRequestRepository, LeaveBalanceRepository (locking queries)
├── entity        User, LeaveRequest, LeaveBalance, LeaveType, LeaveStatus, Role
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · index.css (design tokens)
                  devAccounts.ts (demo logins, development builds only)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Data processing in the services uses Java Streams. Tables are created by Hibernate: `users`, `leave_requests` (employee FK, type, dates, working days, status, decision fields) and `leave_balances` (unique per user, year and type).

## Tests

```bash
cd backend
./mvnw test        # 52 tests on in-memory H2 (no MySQL needed): working days, validation, the year limit, overlap, balances, approval, review context, paging, cancellation, calendar, roles, login throttling, concurrency
```

Front end:

```bash
cd frontend
npm test           # 10 unit tests: years and balances, the request preview, the month grid
npm run e2e        # 29 browser tests (below)
npm run lint
npm run build      # type-check and production build
```

**Browser tests** (`frontend/e2e`, Playwright, using the Edge or Chrome already on your machine; set `PW_CHANNEL=chrome` for Chrome).
`npm run e2e` starts its own backend on in-memory H2 with the demo data (no MySQL, no credentials) and the Vite dev server, so ports
8112 and 5112 must be free. It covers the employee flow, the manager's decisions, the calendar, layout at 390, 768, 1024 and 1440 px (no
sideways scroll, nothing under 44 px to tap), accessibility (axe, WCAG 2.2 AA, light and dark), and dialog and keyboard use.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/LeavePortal.postman_collection.json
```

It runs 38 requests (63 assertions). It uses next year's dates and registers a fresh employee, so it never clashes with the seed data. You can also import the file into the Postman app.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

## Front-end design

**This project's front end is hand-built.** Do not run `../tools/apply_look.py` or `apply_theme.py` on it: they would overwrite the design
with the generator's template look. Colours are semantic tokens in `src/index.css`; fonts are bundled; controls are at least 44 px;
dialogs keep focus inside, and forms do not close on a stray click.

## Images

The login-page photos in `frontend/public/hero` come from [Pexels](https://www.pexels.com) (free licence)
and were downloaded with `../tools/fetch_images.py` using `images.json` (needs `PEXELS_API_KEY`).

## Known limitations

The project is closed after Phases 0 to 2 of the review in `docs/review`. Phases 3 and 4 were **skipped** (decided 2026-12-02), so these remain.

**Features that would need business decisions (Phase 3):**

- Anyone who can reach the sign-up page gets an employee account with a full allowance. There is no HR or admin role.
- Leave can be requested from last year to next year, past dates included; there are no per-type rules.
- Public holidays and half-days are not modelled.
- Allowances are fixed in code: no pro-rata, carry-over or manual adjustments. Unpaid leave has no cap.
- No teams or reporting lines: any manager can decide anyone else's leave, and nothing limits how many people are away at once.
- A request nobody answers stays pending after its dates pass; approved leave that has started cannot be cancelled or shortened.
- No notifications. The reason text, which may include health details, is visible to every manager and kept indefinitely.
- Leave cannot span two calendar years: submit two requests.

**Quality work not done (Phase 4):**

- Tables are managed by Hibernate (`ddl-auto=update`); there are no migrations, and the indexes and new columns have only been exercised on H2.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- Login throttling is in memory, so it resets on restart; registration has no rate limit.
- No Docker setup and no automated builds.
