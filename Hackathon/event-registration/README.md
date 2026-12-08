# Event Registration and Approval System

Admins publish internal events; employees browse upcoming ones, register, and join a waitlist when an event is full. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `event_registration` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8118)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5118)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5118>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `eventadmin` | `admin123` | EVENT_ADMIN |
| `rahul.deshpande` | `admin123` | EVENT_ADMIN |
| `aarav.sharma`, `diya.patel`, `neha.kapoor`, … (26 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** upcoming events as a day-by-day agenda with search, category filter and "only events I am in"; seats shown as a bar and in words; register in one step, or join the waitlist of a full event; an event that overlaps one you already hold is marked and asked to be confirmed; cancel until the event starts, with an optional reason. **My registrations** puts what changed first: a seat that came from the waitlist, an event that was moved (and where it used to be), an event that was cancelled or a removal, each with the reason; then the events to come, and past events on request.
- **Event admin:** a dashboard (upcoming events, seats taken, waitlists, events starting this week, and what needs attention: full events and unpublished drafts); an events list with status tabs, search and paging; create a draft, edit, publish, and cancel with a reason that the registered people see; one page per event with its participants (search, paging, remove one with a reason, download as CSV).
- Search and filter, participant-count dashboard and waitlist (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| Past (already started) events and drafts or cancelled events do not accept registration | `400` |
| An employee cannot register twice for the same event (confirmed or on the waitlist) | `409` |
| Capacity is never exceeded; a full event is refused unless the employee explicitly joins the waitlist | `409`, the message offers the waitlist |
| When a confirmed registration is cancelled, or the capacity is raised, waitlisted people are confirmed automatically, oldest first | automatic |
| Capacity cannot be lowered below the number already confirmed | `400` field error |
| A new event must start in the future, end after it starts, use a known category and have a capacity between 1 and 5000 | `400` with a field error each |
| Started or cancelled events cannot be edited; started events cannot be cancelled; only drafts can be published | `400` / `409` |
| Only the owner can cancel a registration, and only once | `403` / `409` |
| Registering for an event that overlaps one the employee already holds (confirmed or waitlisted) needs `allowOverlap: true`; without it the other event is named. The back-to-back case (one ends as the next starts) is not an overlap | `409` |
| Cancelling an event keeps each registration, marked as ended by the organiser, with the event's reason, for 30 days. Moving a published event that has registrations remembers where and when it was | automatic |
| An admin can remove one participant, with a required reason that the person sees; a freed seat goes to the first person waiting | `200` / `400` / `409` |
| Only admins manage events; only employees register | `403` |

**Concurrency:** registering takes a row lock on the event (under `READ_COMMITTED`), so when many employees go for the last seat exactly one wins and the rest get a clear `409`; a unique (event, employee) constraint settles double clicks; cancelling and capacity changes use the same lock, so the waitlist never over-fills. The tests check all three with parallel threads.

Cancelling keeps the registration row (status CANCELLED) and registering again re-activates it at the back of the queue, which keeps the unique constraint simple. Every cancellation records who ended it (`cancelledBy`) and an optional reason; every waitlist promotion records when (`promotedAt`).
Registering also locks the employee's row (after the event's), so two registrations by one person are checked for a clash one at a time. Times come from `app.timezone` (default `Asia/Kolkata`, or `APP_TIMEZONE`).
Each event response carries the caller's own status (`myStatus`, `myRegistrationId`) so the UI shows Register, Join waitlist or Cancel.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`.

Every list takes optional `page` (from 0) and `size` (1 to 100); without them the whole list comes back, as before. `search` ignores case and treats `%` and `_` as ordinary text. Every response carries an `X-Request-Id`, which also appears on the matching log lines.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | `{"status":"UP"}` |
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/events?search=&category=&page=&size= | any | Upcoming published events with seat counts, own status and `clashesWith` |
| GET | /api/events/categories | any | Event categories |
| POST | /api/registrations | EMPLOYEE | Register `{eventId, joinWaitlist?, allowOverlap?}` |
| GET | /api/registrations/my?scope=&page=&size= | EMPLOYEE | Own registrations by event start (`scope` all, upcoming or past), with waitlist place, and those an organiser ended |
| DELETE | /api/registrations/{id} | EMPLOYEE | Cancel own registration (promotes the waitlist) |
| POST | /api/registrations/{id}/cancel | EMPLOYEE | The same, with an optional `{reason}` |
| GET | /api/admin/events?status=&search=&page=&size= | EVENT_ADMIN | All events |
| GET | /api/admin/events/{id} | EVENT_ADMIN | One event with its seat counts |
| POST | /api/admin/events | EVENT_ADMIN | Create a draft `{title, category, venue, description, startsAt, endsAt, capacity}` |
| PUT | /api/admin/events/{id} | EVENT_ADMIN | Edit an event |
| PUT | /api/admin/events/{id}/publish | EVENT_ADMIN | Publish a draft |
| PUT | /api/admin/events/{id}/cancel | EVENT_ADMIN | Cancel an event and its registrations |
| POST | /api/admin/events/{id}/cancel | EVENT_ADMIN | The same, with an optional `{reason}` the registered people see |
| GET | /api/admin/events/{id}/participants?search=&page=&size= | EVENT_ADMIN | Confirmed participants, then the waitlist |
| POST | /api/admin/registrations/{id}/remove | EVENT_ADMIN | Remove one participant `{reason}` (required) |
| GET | /api/admin/dashboard | EVENT_ADMIN | Seats filled and waitlists per event, full events, drafts, events starting this week |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5118) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/event
├── config        SecurityConfig (JWT filter chain, CORS), ClockConfig, RequiredSettings, DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, RequestIdFilter, JSON 401/403 handlers
├── controller    AuthController, HealthController, EventController (employee), AdminController
├── service       EventService (events, dashboard), RegistrationService (capacity, waitlist, locking), AuthService, LoginAttemptService
├── repo          UserRepository, EventRepository (row lock), RegistrationRepository
├── entity        User, Event, Registration, Role, EventStatus, RegistrationStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components (ui kit, parts, dialogs) · pages · format.ts (tested helpers) · config.ts (branding, nav)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Lists are paged and searched in SQL (ids first, then the rows), seat counts come from one grouped query for the events on the page, and waitlist places from one ids-only query. Tables are created by Hibernate: `users`, `events` (with the cancel reason and where and when a moved event used to be) and `registrations` (event and user FKs, **UNIQUE (event, user)**, status, registration time, when a seat came from the waitlist, who ended it and why).

## Tests

```bash
cd backend
./mvnw test        # 57 tests on in-memory H2 (no MySQL needed): clashes, what registrants are told, removals, waitlist, paging, roles, parallel registrations and removals
cd ../frontend
npm test           # 13 unit tests for the display helpers and the CSV writer
npm run e2e        # 43 browser tests in Edge: every flow, WCAG 2.2 AA (axe) in light and dark, layout at 390, 768, 1024 and 1440 px, keyboard and dialogs
```

`npm run e2e` starts its own backend on in-memory H2 (ports 8118 and 5118 must be free) and never touches MySQL.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Event.postman_collection.json
```

It runs 97 requests (156 assertions). It registers fresh employees and creates uniquely named events each run, so it can be run many times. You can also import the file into the Postman app.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

## Known limitations

Recorded when the project was closed; none of these are built.

- Registrations are not approved individually: they are confirmed automatically while seats last (the waitlist covers the rest).
- There are no e-mail or push notifications: people see what changed on My registrations (a seat from the waitlist, a moved or cancelled event, a removal), not in their inbox. There is no registration deadline, check-in or QR ticket, recurring events, guests, or calendar invitations; these need business rules the use case does not give.
- Registering again after cancelling goes to the back of the waitlist (kept as it was).
- The list pages do not know their total, so they show Previous and Next rather than page numbers.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- New columns (`cancel_reason`, `cancelled_at`, `previous_starts_at`, `previous_venue`, `changed_at` on events; `promoted_at`, `cancelled_by`, `cancel_reason`, `cancelled_at` on registrations) are added by Hibernate (`ddl-auto=update`); check them on your own MySQL after the first start.
