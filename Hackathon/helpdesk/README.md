# IT Help Desk Ticket Management System

Employees raise tickets for technical problems; support agents work a queue ordered by SLA urgency, assign and resolve them. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `help_desk` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8114)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5114)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5114>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `support` | `agent123` | SUPPORT_AGENT |
| `sanjay.rao`, `fatima.sheikh` | `agent123` | SUPPORT_AGENT |
| `aarav.sharma` (a ticket in every state) | `employee123` | EMPLOYEE |
| `diya.patel`, `rohan.mehta`, … (30 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** raise a ticket (the form shows the fix-within time for each priority and points out your unfinished tickets about the same thing); tabs, search and pages over your own tickets; a ticket page with the conversation and full history, up to three attached files with preview and download, and clear actions: cancel while open, confirm a fix, or say it is still broken.
- **Support agent:** a paged queue ordered by deadline, with tabs and counts, filters for priority, assignee and overdue, search, and start work in one click; assign, correct priority and category, ask the employee a question, resolve, close; internal notes only agents see; a dashboard whose figures link into the queue.
- Light and dark mode, phone to desktop, keyboard friendly, checked with axe against WCAG 2.2 AA.

## Business rules

| Rule | Result |
|---|---|
| Title, description, category and priority are mandatory; unknown values are refused | `400` with a field error each |
| Only agents assign, move or triage a ticket; employees raise only on their own behalf and see only their own, never internal notes | `403` / filtered |
| OPEN → IN_PROGRESS → RESOLVED → CLOSED, with `WAITING_ON_EMPLOYEE` as a side step; an employee may cancel an OPEN ticket | `409`, the message lists what is allowed |
| Resolving needs a note (the resolution); asking the employee needs the question | `400` field error |
| The deadline clock pauses while waiting for the employee; their reply resumes work | automatic |
| A resolved ticket can be confirmed (closes it) or, for 5 days, reopened with a reason; reopening starts a new deadline. A comment alone does not reopen it | `409` after the window |
| An agent closing before those 5 days are over must give a reason | `400` field error |
| Resolving a ticket assigned to a colleague needs a confirmation | `409` |
| Deadline by priority: critical 4 h around the clock; high 8, medium 24, low 72 **working** hours (Monday to Friday, 09:00 to 18:00, `app.timezone`) | computed |
| Closed and cancelled tickets take no more changes or comments | `409` |
| Attachments: PNG, JPEG, PDF or text, up to 5 MB, three per ticket, recognised by content, not by name | `400` field error |

**Concurrency:** every change locks the ticket row (under `READ_COMMITTED`), so when two people act on one ticket exactly one wins and the other gets a clear `409`. The tests check this with parallel threads.

The reference (HD-1042) is the ticket id plus 1000, so it never needs a separate counter. One page, `/tickets/{id}`, serves both roles.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take `page` (from 0) and `size`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | Is the service up |
| POST | /api/auth/login, /api/auth/register | public | Token; new accounts are always employees |
| GET | /api/auth/me | any | Current user |
| POST | /api/tickets | EMPLOYEE | Raise `{title, description, category, priority}` |
| GET | /api/tickets/my?status=&search= | EMPLOYEE | Own tickets |
| GET | /api/tickets/similar?category= | EMPLOYEE | Own unfinished tickets in a category |
| GET | /api/tickets/meta | any | Categories and priorities with their hours |
| GET | /api/tickets/{id} | owner / agents | Ticket, conversation, history, files |
| POST | /api/tickets/{id}/comments | owner / agents | `{body, internal?}` (internal: agents only) |
| POST | /api/tickets/{id}/cancel, /confirm, /reopen | owner | `{reason}` for cancel (optional) and reopen |
| POST | /api/tickets/{id}/attachments?name= | owner / agents | The file as the raw request body |
| GET | /api/tickets/{id}/attachments/{fileId} | owner / agents | Download |
| GET | /api/agent/tickets?status=&active=&priority=&assignee=&overdue=&search= | SUPPORT_AGENT | The queue |
| GET | /api/agent/tickets/counts | SUPPORT_AGENT | Counts for the tabs |
| PUT | /api/agent/tickets/{id}/assign | SUPPORT_AGENT | `{assignee}` (empty = unassigned) |
| PUT | /api/agent/tickets/{id}/status | SUPPORT_AGENT | `{status, note?, confirmNotMine?}` |
| PUT | /api/agent/tickets/{id}/triage | SUPPORT_AGENT | `{category?, priority?}` |
| GET | /api/agent/agents, /api/agent/dashboard | SUPPORT_AGENT | Agent loads; figures |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5114) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/helpdesk
├── config        security, clock, business-hours deadlines, schema upgrade, history backfill, demo data
├── security      JWT service and filter, JSON 401/403 handlers
├── controller    auth, tickets, agent, health
├── service       TicketService (tickets, queue, flow, comments, files, dashboard), AuthService, LoginAttemptService
├── repo          Spring Data repositories (row locks, paged queries, counts)
├── entity        User, Ticket, TicketComment, TicketEvent, Attachment and the enums
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · devAccounts.ts (development only)
```

Controllers handle HTTP only, services hold the business rules, repositories filter, page and count in the database. Hibernate creates the tables. On an existing MySQL database, old native `ENUM` columns are converted to text once at startup (**try this on a copy first**), and older tickets get a basic history.

## Tests

```bash
cd backend && ./mvnw test      # 48 tests on in-memory H2: flow, permissions, deadlines, files, parallel changes
cd frontend && npm test        # unit tests
cd frontend && npm run e2e     # browser tests; starts its own H2 backend (ports 8114 and 5114 must be free), uses installed Edge
```

The browser tests cover both roles, four screen widths, keyboard use and axe (light and dark). Most backend tests count deadlines around the clock; `SlaTest` covers working hours.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable): 75 requests, 124 assertions.

```bash
postman collection run docs/postman/HelpDesk.postman_collection.json
```

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data), `APP_TIMEZONE` (default `Asia/Kolkata`). Working hours and the reopen window are `app.sla.*` and `app.reopen-days` in `application.properties`.

## Known limitations

- No email or push notifications.
- No public-holiday calendar: working hours know weekdays only.
- Files are stored in the database and are not virus-scanned.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
