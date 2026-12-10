# Visitor Management System

Employees pre-register visitors and get a pass code to share; security sees who is expected today, checks visitors in and out and keeps a daily record. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `visitor_management` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8104)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5104)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5104>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `security` | `guard123` | SECURITY_ADMIN |
| `rohit.gate` | `guard123` | SECURITY_ADMIN |
| `aarav.sharma` (four visitors: expected today with pass `VP-100001`, inside now, yesterday's, tomorrow's) | `employee123` | EMPLOYEE |
| `diya.patel`, `rohan.mehta`, … (30 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** invite a visitor and get a pass code with a QR-style pattern; tabs, search and pages over your invitations; a visit page with its history; edit or cancel an unused invitation; see which of your visitors are in the building.
- **Security:** a gate screen with today's counts, pass-code lookup, a paged list searchable across days; check in (optionally noting an ID), check out, refuse entry, undo a wrong check-in, register walk-ins; visitors left from earlier days are flagged; a daily report.
- Light and dark mode, phone to desktop, keyboard friendly, checked with axe against WCAG 2.2 AA.

## Business rules

| Rule | Result |
|---|---|
| Visitor name, phone and purpose are mandatory; the phone number must look like one | `400` with a field error each |
| A visit is booked for today up to 90 days ahead | `400` field error |
| Only security checks visitors in or out; only the host edits or cancels | `403` |
| No check-out before check-in, and neither happens twice | `409` |
| Check-in and refusal happen only on the expected date; refusing needs a reason | `400` |
| A check-in can be undone for 10 minutes; undoing a walk-in cancels it | `409` afterwards |
| Closing a visit left open from an earlier day needs a note | `400` field error |
| A walk-in is registered for a named employee and checked in at once | |
| ID is optional: the kind and the last 4 characters only, never shown to the host | `400` field error |
| The same host cannot invite the same number twice for one day (a 10-digit number is the same with +91) | `409` |

**Concurrency:** inviting and walk-ins lock the host row, and every other change locks the visit row, so a double click makes one pass and two guards cannot act on one visitor at once. The tests check this with parallel threads.

"Today" follows `app.timezone`. A visitor who never came is not a status: an invitation still EXPECTED after its day is shown as "Did not come". The pattern on the pass is QR-style, not a scannable QR code.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take `page` (from 0) and `size`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | Is the service up |
| POST | /api/auth/login, /api/auth/register | public | Token; new accounts are always employees |
| GET | /api/auth/me | any | Current user |
| POST | /api/visitors | EMPLOYEE | `{visitorName, phone, company?, purpose, expectedDate, expectedTime?}` |
| GET | /api/visitors/my?when=&status=&search= | EMPLOYEE | Own invitations (`when`: upcoming, today, history, all) |
| GET | /api/visitors/my/summary, /arrivals | EMPLOYEE | Tab counts; own visitors inside now |
| GET, PUT, DELETE | /api/visitors/{id} | owner | History; edit; cancel |
| GET | /api/security/visitors?date=&status=&search= | SECURITY_ADMIN | Gate list (today by default; a search without a date looks at all days) |
| POST | /api/security/visitors | SECURITY_ADMIN | Walk-in `{visitorName, phone, company?, purpose, hostUsername, idType?, idLast4?}` |
| GET | /api/security/visitors/{id} | SECURITY_ADMIN | Visit and history |
| GET | /api/security/overstays, /hosts?search=, /pass/{code}, /stats | SECURITY_ADMIN | Not checked out; employees; pass lookup; figures |
| PUT | /api/security/visitors/{id}/check-in | SECURITY_ADMIN | `{idType?, idLast4?}` |
| PUT | /api/security/visitors/{id}/check-out | SECURITY_ADMIN | `{note?}` |
| PUT | /api/security/visitors/{id}/refuse | SECURITY_ADMIN | `{reason}` |
| PUT | /api/security/visitors/{id}/undo-check-in | SECURITY_ADMIN | Take back a check-in |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5104) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/visitors
├── config        security, clock, schema upgrade, history backfill, demo data
├── security      JWT service and filter, request ids, JSON 401/403 handlers
├── controller    auth, visitors (employee), security desk, health
├── service       VisitService (invitations, gate work, statistics), AuthService, LoginAttemptService
├── repo          Spring Data repositories (row locks, paged queries, counts)
├── entity        User, Visit, VisitEvent and the enums
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · devAccounts.ts (development only)
```

Controllers handle HTTP only, services hold the business rules, repositories filter, page and count in the database. Hibernate creates the tables. On an existing MySQL database, old native `ENUM` columns are converted to text once at startup (**try this on a copy first**), and older visits get a basic history.

## Tests

```bash
cd backend && ./mvnw test      # 43 tests on in-memory H2: gate rules, roles, history, search, parallel changes
cd frontend && npm test        # unit tests
cd frontend && npm run e2e     # browser tests; starts its own H2 backend (ports 8104 and 5104 must be free), uses installed Edge
```

The browser tests cover both roles, four screen widths, keyboard use and axe (light and dark).

API walkthrough with the Postman CLI (backend must be running; the run is repeatable): 55 requests, 89 assertions.

```bash
postman collection run docs/postman/Visitors.postman_collection.json
```

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data), `APP_TIMEZONE` (default `Asia/Kolkata`). The booking limit and undo window are `app.visit.*` in `application.properties`.

## Known limitations

- No photo capture, badge printing, scannable QR code, email or SMS.
- Visitors' names and phone numbers are kept indefinitely; there is no deletion on request.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
