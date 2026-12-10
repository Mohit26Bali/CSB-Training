# Customer Complaint Management Portal

Customers file complaints and follow them on a timeline to a written resolution; support agents work a priority-ordered queue, assign, resolve and close. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `complaint_portal` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8117)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5117)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5117>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `agent` | `agent123` | SUPPORT_AGENT |
| `kiran.bhat`, `zoya.khan` | `agent123` | SUPPORT_AGENT |
| `aarav.sharma` (a complaint in every state, one waiting to be rated) | `customer123` | CUSTOMER |
| `diya.patel`, `rohan.mehta`, … (30 customers) | `customer123` | CUSTOMER |

## Features

- **Customer:** file a complaint (and be shown an unfinished one about the same thing); follow it as a conversation with targets; reply, withdraw while open, confirm or reopen a resolution, and rate it; a searchable, paged list that says what is needed from them.
- **Support agent:** a queue with tabs and counts, overdue flags, priority, category and assignee filters, search and paging; start work in one click; ask the customer and wait; reply, keep internal notes, correct priority or category, assign, resolve and close; a statistics page that links into the queue.
- Priority, category filtering and complaint statistics (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| Subject, description, category and priority are mandatory; unknown values are refused | `400` field errors |
| A customer only ever sees and changes their own complaints, and never sees internal notes | `403` |
| OPEN, IN_PROGRESS, WAITING_ON_CUSTOMER, RESOLVED, CLOSED; resolved can go back to work; CLOSED and WITHDRAWN are final | `409`, the message lists what is allowed |
| Resolving needs notes; asking the customer needs the question; a customer reply resumes work and the wait does not count against the target | `400` / automatic |
| A resolved complaint: the customer confirms it (closes) or reopens it with a reason within 7 days, which clears the old answer and rating | `400` / `409` |
| An agent closing before those 7 days are up must give a reason; resolving a colleague's complaint needs a confirmation | `400` / `409` |
| Withdraw only while OPEN; rate once, only after resolution | `409` |
| Targets by priority (first reply / resolution): urgent 2 h / 1 day, high 8 h / 3 days, medium 24 h / 5 days, low 48 h / 10 days | overdue is flagged |

**Concurrency:** every change locks the complaint row (under `READ_COMMITTED`). Parallel tests cover two agents resolving at once, a double-clicked rating, the customer reopening while an agent closes, and a reply against a resolve.

**Enums are stored as text.** On MySQL, Hibernate creates a plain enum field as a native `ENUM` column and never alters it, so a new value (this release adds `WAITING_ON_CUSTOMER`, `WITHDRAWN` and new event types) would be refused on an existing database. The entities map every enum as `varchar`, and `SchemaUpgrade` converts old columns once, on start. **Check it on a copy of your real database before relying on it**: it could only be tested here against H2.

The timeline is stored as events, so it can never disagree with the complaint itself. The reference (CMP-2042) is the complaint id plus 2000.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take optional `page` (from 0) and `size` (1 to 100).

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | Is the app up |
| POST | /api/auth/login, /register | public | Log in; create a customer account |
| GET | /api/auth/me, /api/complaints/meta | any | Current user; categories and priorities |
| POST | /api/complaints | CUSTOMER | File `{subject, description, category, priority}` |
| GET | /api/complaints/my, /similar?category= | CUSTOMER | Own complaints; unfinished similar ones |
| GET | /api/complaints/{id} | owner / agents | A complaint with its timeline |
| POST | /api/complaints/{id}/messages, /withdraw, /confirm, /reopen, /feedback | CUSTOMER | Reply, withdraw, confirm, reopen, rate |
| GET | /api/agent/complaints?status=&active=&priority=&category=&assignee=&overdue=&search= | SUPPORT_AGENT | The queue |
| GET | /api/agent/complaints/counts, /agents, /statistics | SUPPORT_AGENT | Tab counts, agent loads, figures |
| PUT | /api/agent/complaints/{id}/assign, /status, /triage | SUPPORT_AGENT | Assign; move `{status, note?, confirmNotMine?}`; correct priority or category |
| POST | /api/agent/complaints/{id}/messages `{text, internal?}` | SUPPORT_AGENT | Reply or internal note |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5117) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/complaints
├── config        SecurityConfig (JWT filter chain, CORS), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    AuthController, ComplaintController (everyone), AgentController
├── service       ComplaintService (complaints, queue, assignment, status flow, timeline, feedback, statistics), AuthService, LoginAttemptService
├── repo          UserRepository, ComplaintRepository (row lock), ComplaintEventRepository
├── entity        User, Complaint, ComplaintEvent, Role, Category, Priority, ComplaintStatus (knows its legal next steps), EventType
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav, demo accounts)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Lists are filtered, searched, sorted and counted in SQL. Tables are created by Hibernate: `users`, `complaints` (customer and assignee FKs, status, resolution, rating) and `complaint_events` (the timeline).

## Tests

```bash
cd backend
./mvnw test        # 46 tests on in-memory H2 (no MySQL needed)

cd frontend
npm test           # 7 unit tests
npm run build      # type-check and production build
npm run e2e        # 31 browser tests in Edge/Chrome: both roles' workflows, 4 screen sizes, axe WCAG 2.2 AA in light and dark, 44 px targets, keyboard
```

`npm run e2e` starts its own backend on port 8117 (in-memory H2 with the demo data, no MySQL and no real credentials) and Vite on 5117, so both ports must be free. `SHOTS=1 npx playwright test screenshots` refreshes `docs/review/evidence/after-*.png`.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Complaints.postman_collection.json
```

It runs 73 requests (118 assertions): the original ones (one now gives a reason for closing early) and folder 8 for the new behaviour.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

Also optional: `APP_TIMEZONE` (default `Asia/Kolkata`: every time, target and chart day follows it). Targets (`app.targets.*`) and the reopen window (`app.reopen-days`) are in `application.properties`. Every response carries an `X-Request-Id`, which is also on every log line.

## Look and feel

No stock photos: type and colour (plum, Source Serif and Source Sans, both self-hosted) carry the design in light and dark mode. Controls are at least 44 px, dialogs trap focus and return it, and the queue is a table on wide screens and cards on a phone. Demo passwords are only compiled into development builds. (`images*.json` and `../tools/fetch_images.py` are left from the earlier photo version; nothing uses them.)

## Known limitations

- No attachments, no email or SMS notifications to the customer.
- A closed complaint is final; a customer with a new problem files a new complaint.
- Search uses `LIKE` over several columns, which would want a search index for very large volumes.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
