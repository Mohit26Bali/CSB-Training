# Community Maintenance Request System

Residents report maintenance problems and follow them to completion; facility managers assign technicians, move requests through the work and record what was done. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `community_maintenance` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8110)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5110)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5110>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `facility` | `manager123` | FACILITY_MANAGER |
| `ravi.menon` | `manager123` | FACILITY_MANAGER |
| `aarav.sharma` (a request in every state) | `resident123` | RESIDENT |
| `diya.patel`, `rohan.mehta`, … (30 residents) | `resident123` | RESIDENT |

## Features

- **Resident:** report a problem (category, description, location, priority); see own requests with a five-step journey (reported, assigned, in progress, resolved, closed), who is assigned, how long it has waited and, once done, what was done.
- **Facility manager:** a queue ordered by urgency (emergencies first, then the longest waiting) with filters for status, category, priority and age, and search by place, problem, reference (MR-3042) or resident; assign or reassign a technician (those of the right trade and with the fewest jobs listed first); start work, resolve with notes, close; a technician directory (add, make unavailable); a dashboard with where requests are, ageing counts, requests per category and each technician's workload.
- Priority, category dashboard, search and filter, and an aging indicator (the case's bonus features).
- **A history for every request** (who did what and when, including reassignments and every remark), a **target time by priority** with an overdue state, **resident controls** (cancel while open or assigned, add a note, confirm it was fixed, reopen it within 7 days), **duplicate handling** (a warning when the same problem is already reported, and managers can link repeats to the original) and a **trade check** when assigning someone of a different trade.

## Business rules

| Rule | Result |
|---|---|
| Category, description, location and priority are mandatory; unknown categories and priorities are refused | `400` with a field error each |
| Only facility managers assign or change status; only residents report, and residents see only their own requests | `403` |
| The flow is OPEN, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED. ASSIGNED comes only from assigning a technician; a resolved request can go back to IN_PROGRESS; closed is final | `409` / `400` |
| Resolution notes are mandatory to resolve; the resident sees them | `400` field error |
| Only active technicians can be assigned; a technician with active jobs cannot be made unavailable; technician names are unique | `400` |
| Aging of an active request: under 2 days is fresh, 2 to 4 days ageing, 5 or more stale | computed |
| Every request has a due time from its priority (emergency 4 hours, high 24 hours, medium 3 days, low 7 days; settings `app.targets.*-hours`). Past it, an active request is **overdue**. Never enforced | computed |
| A technician whose trade differs from the request's category needs `allowTradeMismatch: true`; a generalist (trade OTHER) and OTHER requests never do | `409` "Confirm to assign anyway." |
| A resident may cancel their request while it is open or assigned (optional reason), add notes while it is active, confirm a resolved one (closes it) or reopen it with a reason within 7 days of resolving (`app.reopen-days`). Cancelled is final | `409` / `400` / `403` |
| A manager can close a request as a duplicate of another still-active one; the original counts both reports | `409` if either is finished |
| Residents never see internal notes or which technician it was moved between | filtered |

**Concurrency:** every assignment and status change locks the request row (under `READ_COMMITTED`), so when several managers click Start work on the same assigned request, or two resolve it, exactly one wins and the others get a clear `409`. The tests check both with parallel threads.

The reference (MR-3042) is the request id plus 3000. Residents' requests are never edited after they are sent; the manager's notes carry the story.
The technician list is separate from user accounts: technicians can be staff or outside vendors and do not log in.

## API

All endpoints except login and register need `Authorization: Bearer <token>`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| POST | /api/requests | RESIDENT | Report `{category, description, location, priority}` |
| GET | /api/health | public | `{"status":"UP"}` |
| GET | /api/requests/my?status=&search=&page=&size= | RESIDENT | Own requests (page and size are optional, size 1 to 100) |
| GET | /api/requests/similar?category=&location= | RESIDENT | Active requests already covering the same problem in the same place |
| POST | /api/requests/{id}/cancel | RESIDENT (owner) | Withdraw while open or assigned `{reason?}` |
| POST | /api/requests/{id}/notes | RESIDENT (owner) | Add a detail while active `{text}` |
| POST | /api/requests/{id}/confirm | RESIDENT (owner) | Say it was fixed (closes it) |
| POST | /api/requests/{id}/reopen | RESIDENT (owner) | Say it was not, within 7 days `{reason}` |
| GET | /api/requests/{id}/events | owner / managers | The history (residents do not get internal notes or reassignments) |
| GET | /api/requests/meta | any | Categories and priorities |
| GET | /api/requests/{id} | owner / managers | One request |
| GET | /api/manager/requests?status=&active=&priority=&category=&technicianId=&aging=&overdue=&search=&sort=&page=&size= | FACILITY_MANAGER | The queue. `sort` is urgency (default), oldest, newest or overdue; `search` takes text or a reference (MR-3042) |
| GET | /api/manager/requests/counts | FACILITY_MANAGER | Counts for the queue's tabs, from one grouped query |
| POST | /api/manager/requests/{id}/notes | FACILITY_MANAGER | A note `{text, internal?}` |
| PUT | /api/manager/requests/{id}/duplicate-of/{originalId} | FACILITY_MANAGER | Close as a repeat of another active request |
| PUT | /api/manager/requests/{id}/assign | FACILITY_MANAGER | Assign `{technicianId, allowTradeMismatch?}` (moves OPEN to ASSIGNED) |
| PUT | /api/manager/requests/{id}/status | FACILITY_MANAGER | Move `{status, notes?}` (notes mandatory for RESOLVED; a remark on any change is kept in the history) |
| GET | /api/manager/technicians | FACILITY_MANAGER | Technicians with their active jobs |
| POST | /api/manager/technicians | FACILITY_MANAGER | Add `{name, trade, phone?}` |
| PUT | /api/manager/technicians/{id} | FACILITY_MANAGER | Edit `{name, trade, phone?}` |
| PUT | /api/manager/technicians/{id}/active?value= | FACILITY_MANAGER | Make available or unavailable |
| GET | /api/manager/dashboard | FACILITY_MANAGER | Statuses, ageing, categories, technician load |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5110) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/maintenance
├── config        SecurityConfig (JWT filter chain, CORS), ClockConfig, Targets (due times), DataInitializer (demo data), EventBackfill (history for older requests), SchemaUpgrade (see below)
├── security      JwtService, JwtAuthenticationFilter, RequestIdFilter, JSON 401/403 handlers
├── controller    AuthController, RequestController (everyone), ManagerController
├── service       MaintenanceService (requests, queue, assignment, status flow, technicians, dashboard), AuthService, LoginAttemptService
├── repo          UserRepository, MaintenanceRequestRepository (row lock, SQL queue and counts), TechnicianRepository (row lock), RequestEventRepository
├── entity        User, MaintenanceRequest, Technician, RequestEvent (the history), Role, Category, Priority, RequestStatus (knows its legal next steps), EventType
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav, demo accounts)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Lists are filtered, searched, sorted and counted in SQL (ids first, then the rows), and paged when `page` and `size` are given. Tables are created by Hibernate: `users`, `technicians` (unique name, trade, active), `maintenance_requests` (resident and technician FKs, status, location, due time, reports, resolution notes) and `request_events` (the history).

**Concurrency:** assigning a technician and making one unavailable both take the technician's row lock first (then the request's), so a technician can never end up unavailable while holding a job; linking duplicates takes both requests' locks, lowest id first. Parallel tests cover both.

**Enums are stored as text.** On MySQL, Hibernate creates a plain enum field as a native `ENUM` column and never alters it, so a new value (this release adds `CANCELLED`) would be refused on an existing database. The entities now map every enum as `varchar`, and `SchemaUpgrade` turns any old native-enum column into `varchar(30)` once, on start. It does nothing on a new database. **Check it on a copy of your real database before relying on it**: it could only be tested here against H2.

## Tests

```bash
cd backend
./mvnw test        # 86 tests on in-memory H2 (no MySQL needed): the rules, history, resident controls, duplicates, targets, paging and search, security of every endpoint, the demo data, and parallel updates
```

Front end:

```bash
cd frontend
npm test           # 15 unit tests (formatting, filters, the trade-mismatch rule, queue tabs)
npm run build      # type-check and production build
npm run e2e        # 42 browser tests in Edge/Chrome: both roles' workflows, 4 screen sizes, axe WCAG 2.2 AA in light and dark, 44 px targets, keyboard
```

`npm run e2e` starts its own backend on port 8110 (in-memory H2 with the demo data, no MySQL and no real credentials) and Vite on 5110, so both ports must be free. It uses the Edge or Chrome already installed (`PW_CHANNEL`, default `msedge`). `SHOTS=1 npx playwright test screenshots` refreshes `docs/review/evidence/after-*.png`.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Maintenance.postman_collection.json
```

It runs 102 requests (167 assertions): the original 53, then folder 8 for the hardening pass. It registers a fresh resident and uses a uniquely named location and technician each run, so it can be run many times. You can also import the file into the Postman app.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data), `APP_TIMEZONE` (default `Asia/Kolkata`: every time, ageing and due date follows it, not the server's). Targets and the reopen window are `app.targets.*-hours` and `app.reopen-days` in `application.properties`. Every response carries an `X-Request-Id`, and the same id is on every log line.

## Look and feel

No stock photos. The sign-in page draws the five steps of a request (reported, assigned, started, resolved, closed) and the rest is type and colour: an olive and brass palette in light and dark mode, Bricolage Grotesque for headings and Public Sans for text, both self-hosted (no request to Google Fonts). Controls are at least 44 px tall, dialogs trap focus and return it to the control that opened them, and the manager queue is a table on wide screens and cards, with the filters folded away, on a phone. The demo passwords are only compiled into development builds (`import.meta.env.DEV`), never into `npm run build`.

(`images.json`, `images-look.json` and `../tools/fetch_images.py` are left from the earlier photo version; nothing uses them now.)

## Known limitations

- No photos of the problem, no scheduled visits and no notifications.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
