# Hostel Room Allocation System

Wardens manage rooms and allocate beds; students browse free rooms, send a request and follow it from the waiting list to their room. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `hostel_allocation` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8103)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5103)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5103>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `warden` | `admin123` | HOSTEL_ADMIN |
| `mahesh.kulkarni` | `admin123` | HOSTEL_ADMIN |
| `aarav.sharma` (no room, no request: try the whole flow) | `student123` | STUDENT |
| `diya.patel` (has a room), `rohan.mehta` (pending request), … (30 students) | `student123` | STUDENT |

## Features

- **Student:** see rooms with a free bed (filter by type, with the beds drawn as filled and empty squares); request a room with an optional preferred type and a note; see the place on the waiting list and how long the request has waited; cancel a pending request (with an optional reason); see the room, who allocated it and where they were moved from; see the reason for any rejection, and whether the room given is not the type they asked for.
- **Warden:**
  - **Board:** the whole building at a glance, floors as rows and rooms as tiles with one square per bed. Select a room to see who lives there, then move or mark residents as left, or edit the room.
  - **Requests:** the waiting list first, oldest first, with search, status filter and paging. Allocating shows rooms of the preferred type first and asks for a confirmation when the room is another type or earlier requests would be passed over. Several waiting requests can be rejected at once with one reason.
  - **Residents:** search, move a resident to another room in one step, mark as left with a reason, and see every past stay with who ended it and why.
  - **Rooms:** filter by type, open or closed, search by number; add and edit rooms.
- Room type filtering, occupancy dashboard and waiting list (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| Room numbers are unique (case and spaces ignored) | `400` field error |
| Capacity is 1 to 12 beds and can never be lowered below the number of residents | `400` field error |
| A room that students live in cannot be closed or change type until they have left or been moved | `400` field error naming them |
| Editing a room without sending `active` keeps it open or closed as it was | |
| A student can have only one pending request, and none while they already have a room | `409` |
| A room can only be given while it is open and has a free bed | `400` (closed) / `409` (full) |
| A student can only ever live in one room at a time | `409` |
| A decided request cannot be decided again; only a pending request can be cancelled, and only by its owner | `409` / `403` |
| Rejecting needs a reason, which the student sees | `400` field error |
| A request may be approved ahead of the line, or into a room of another type than asked for. The response says so (`skippedAhead`, `typeDiffers`) and the screen asks the warden to confirm | `200` |
| Moving a resident ends the old stay and starts the new one in one step, into an open room with a free bed, so they are never without a bed | `400` / `409` |
| Only wardens manage rooms and decide; only students request | `403` |

**Concurrency:** approving locks the room row, then the student row, and only then loads the request (under `READ_COMMITTED`), so two wardens cannot fill the last bed twice, one request cannot be approved into two rooms, and a double-clicked request creates one request. The tests check all three with parallel threads.

Students only see how many beds are free in a room, never who lives there. Only the warden sees occupants.
Rooms under maintenance (closed) are left out of the free-bed list, the beds and the occupancy percentage, which therefore cannot pass 100%. Students who still live in a closed room (from before closing was refused) are counted separately as `residentsInClosedRooms`.

Moving locks both rooms (lowest id first, so two moves cannot wait on each other) and then the student. Times come from `app.timezone` (default `Asia/Kolkata`, or `APP_TIMEZONE`).

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`.

Every list takes optional `page` (from 0) and `size` (1 to 100); without them the whole list comes back, as before. `search` ignores case and treats `%` and `_` as ordinary text. Every response carries an `X-Request-Id`, which also appears on the matching log lines.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | `{"status":"UP"}` |
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/rooms?type=&page=&size= | any | Active rooms with a free bed |
| GET | /api/rooms/types | any | Room types |
| POST | /api/requests | STUDENT | Ask for a room `{preferredType?, note?}` |
| GET | /api/requests/my?page=&size= | STUDENT | Own requests, newest first, with waiting-list position |
| DELETE | /api/requests/{id} | STUDENT | Cancel a pending request |
| POST | /api/requests/{id}/cancel | STUDENT | The same, with an optional `{reason}` |
| GET | /api/allocation/my | STUDENT | Current room (`204` when none) |
| GET | /api/admin/rooms?type=&open=&floor=&search=&page=&size= | HOSTEL_ADMIN | Rooms with occupants |
| POST | /api/admin/rooms | HOSTEL_ADMIN | Create a room `{number, floor, type, capacity, active?}` |
| PUT | /api/admin/rooms/{id} | HOSTEL_ADMIN | Edit a room |
| GET | /api/admin/requests?status=&search=&page=&size= | HOSTEL_ADMIN | Requests: waiting list first (oldest first), then the rest newest first |
| PUT | /api/admin/requests/{id}/approve | HOSTEL_ADMIN | Allocate `{roomId}` |
| PUT | /api/admin/requests/{id}/reject | HOSTEL_ADMIN | Reject `{reason}` |
| GET | /api/admin/allocations?activeOnly=&roomId=&search=&page=&size= | HOSTEL_ADMIN | Residents (current or all) |
| PUT | /api/admin/allocations/{id}/vacate | HOSTEL_ADMIN | The student leaves; optional `{reason}`; records who |
| PUT | /api/admin/allocations/{id}/move | HOSTEL_ADMIN | Move to another room `{roomId, reason?}` |
| GET | /api/admin/dashboard | HOSTEL_ADMIN | Occupancy of open rooms, by room type, closed rooms, oldest waiting request |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5103) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/hostel
├── config        SecurityConfig (JWT filter chain, CORS), ClockConfig, RequiredSettings, DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, RequestIdFilter, JSON 401/403 handlers
├── controller    AuthController, HealthController, RoomController (student), AdminController
├── service       RoomService (rooms), HostelService (requests, allocation, locking, dashboard), AuthService, LoginAttemptService
├── repo          UserRepository (row lock), RoomRepository (row lock), RoomRequestRepository, RoomAllocationRepository
├── entity        User, Room, RoomRequest, RoomAllocation, Role, RoomType, RequestStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components (ui kit, parts, dialogs) · pages · format.ts (tested helpers) · config.ts (branding, nav)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Lists are paged and searched in SQL (ids first, then the rows), and waiting-list places come from one query for the ids of the pending requests. Tables are created by Hibernate: `users`, `rooms` (unique number), `room_requests` (student, status, decision, room, requests passed over) and `room_allocations` (room, student, vacated-at, who and why, moved-from).

## Tests

```bash
cd backend
./mvnw test        # 56 tests on in-memory H2 (no MySQL needed): room rules, closed rooms, waiting list, moves, paging, history, roles, parallel approvals and moves
cd ../frontend
npm test           # 12 unit tests for the display helpers
npm run e2e        # 45 browser tests in Edge: every flow, WCAG 2.2 AA (axe) in light and dark, layout at 390, 768, 1024 and 1440 px, keyboard and dialogs
```

`npm run e2e` starts its own backend on in-memory H2 (ports 8103 and 5103 must be free) and never touches MySQL.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Hostel.postman_collection.json
```

It runs 90 requests (141 assertions). It registers fresh students and creates uniquely numbered rooms each run, so it can be run many times. You can also import the file into the Postman app.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

## Known limitations

Recorded when the project was closed; none of these are built.

- No gender-based blocks, fees, deposits, move-in or move-out dates, roommate preferences, maintenance tickets, notifications, or importing students from a spreadsheet. These need business rules that the use case does not give.
- A student cannot ask to move; the warden moves them.
- A rejected student can ask again straight away (kept as it was).
- The list pages do not know their total, so they show Previous and Next rather than page numbers.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- New columns (`skipped_ahead`, `vacated_by`, `vacate_reason`, `moved_from`) are added by Hibernate (`ddl-auto=update`); check them on your own MySQL after the first start.
