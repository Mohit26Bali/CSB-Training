# Digital Parking Slot Management System

Admins manage the slots and allocate them; employees see free slots on a floor map, request one with their vehicle number and follow the request until they have a slot. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `parking_slots` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8106)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5106)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5106>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `parkadmin` | `admin123` | PARKING_ADMIN |
| `lata.deshmukh` | `admin123` | PARKING_ADMIN |
| `aarav.sharma` (no slot, no request: try the whole flow) | `employee123` | EMPLOYEE |
| `diya.patel` (has a slot), `rohan.mehta` (pending request), … (30 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** see the free slots by floor (filter by floor); request a slot with a vehicle number, an optional preferred floor and a note; see the place in the queue and how long the request has waited; cancel a pending request (with an optional reason); see the allocated slot and vehicle, whether it is on another floor than asked for or a reserved bay, and the slots held before; see the reason for any rejection.
- **Parking admin:**
  - **Lot:** the whole lot at a glance, floors as rows and bays as tiles that say Free, In use, Reserved or Closed in words (with the vehicle on a taken bay). Select a bay to see who is parked there, then move or release them, or edit the slot.
  - **Requests:** the queue first, oldest first, with search (employee, vehicle or slot), status filter and paging. Allocating lists the preferred floor first and asks for a confirmation when the slot is on another floor, is a reserved bay, or earlier requests would be passed over. Several waiting requests can be rejected at once with one reason.
  - **Allocations:** search, move an employee to another slot in one step, release with a reason, and see every ended allocation with who ended it and why.
  - **Slots:** filter by floor and status, search by code, add and edit slots.
- Vehicle number registration, floor-wise filtering and occupancy dashboard (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| A slot has at most one active allocation | `409` |
| An employee has at most one active slot, and one pending request at a time | `409` |
| Only AVAILABLE slots can be allocated. A reserved bay can be given only when the admin confirms it (`allowReserved: true`); a bay under maintenance never can | `400` |
| A slot that is in use keeps its code, floor and status until it is released or the employee is moved | `400` field error naming the employee |
| A vehicle can be on only one pending request, and a preferred floor must be a floor that has slots | `409` / `400` field error |
| A request may be approved ahead of the queue, or into a slot on another floor than asked for. The response says so (`skippedAhead`, `floorDiffers`) and the screen asks the admin to confirm | `200` |
| Moving an employee ends the old allocation and starts the new one in one step, into a free slot, so they are never without a slot | `400` / `409` |
| A vehicle number is tidied up (`mh 12-ab 1234` becomes `MH12AB1234`), must be 6 to 12 letters or digits and cannot be parked in two slots | `400` field error / `409` |
| Slot codes are unique (case and spaces ignored) | `400` field error |
| A decided request cannot be decided again; only a pending request can be cancelled, and only by its owner | `409` / `403` |
| Rejecting needs a reason, which the employee sees | `400` field error |
| Only admins manage slots and decide; only employees request | `403` |

**Concurrency:** approving locks the slot row, then the employee row, and only then loads the request (under `READ_COMMITTED`), so two admins cannot give out the same slot, one request cannot be approved into two slots, and a double-clicked request creates one request. The tests check all three with parallel threads.

Employees only see which slots are free, never who holds the others. The admin map shows occupant and vehicle on hover.
Whether a slot is occupied is derived from the allocations table; the slot's own status is only AVAILABLE, RESERVED or MAINTENANCE.
Usable bays are the available ones plus reserved bays that are held, so occupancy cannot pass 100%. Moving locks both slots (lowest id first, so two moves cannot wait on each other) and then the employee. Times come from `app.timezone` (default `Asia/Kolkata`, or `APP_TIMEZONE`).

One vehicle on one pending request is checked when the request is sent; two requests sent in the same instant can both get in, and the second then fails at approval (`409`), so a car can never be given two slots.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`.

Every list takes optional `page` (from 0) and `size` (1 to 100); without them the whole list comes back, as before. `search` ignores case and treats `%` and `_` as ordinary text. Every response carries an `X-Request-Id`, which also appears on the matching log lines.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | `{"status":"UP"}` |
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/slots?floor=&page=&size= | any | Free slots (available and not held) |
| GET | /api/slots/floors | any | Floors that have slots |
| POST | /api/parking/requests | EMPLOYEE | Ask `{vehicleNumber, preferredFloor?, note?}` |
| GET | /api/parking/requests/my?page=&size= | EMPLOYEE | Own requests, newest first, with queue position |
| DELETE | /api/parking/requests/{id} | EMPLOYEE | Cancel a pending request |
| POST | /api/parking/requests/{id}/cancel | EMPLOYEE | The same, with an optional `{reason}` |
| GET | /api/parking/allocation/my | EMPLOYEE | Current slot (`204` when none) |
| GET | /api/parking/allocations/my?page=&size= | EMPLOYEE | Every slot held, newest first |
| GET | /api/admin/slots?floor=&status=&search=&page=&size= | PARKING_ADMIN | Slots with occupants |
| POST | /api/admin/slots | PARKING_ADMIN | Create a slot `{code, floor, status?}` |
| PUT | /api/admin/slots/{id} | PARKING_ADMIN | Edit a slot or change its status |
| GET | /api/admin/requests?status=&search=&page=&size= | PARKING_ADMIN | Requests: the queue first (oldest first), then the rest newest first |
| PUT | /api/admin/requests/{id}/approve | PARKING_ADMIN | Allocate `{slotId, allowReserved?}` |
| PUT | /api/admin/requests/{id}/reject | PARKING_ADMIN | Reject `{reason}` |
| GET | /api/admin/allocations?activeOnly=&slotId=&search=&page=&size= | PARKING_ADMIN | Allocations (current or all) |
| PUT | /api/admin/allocations/{id}/release | PARKING_ADMIN | End an allocation; optional `{reason}`; records who |
| PUT | /api/admin/allocations/{id}/move | PARKING_ADMIN | Move to another slot `{slotId, allowReserved?, reason?}` |
| GET | /api/admin/dashboard | PARKING_ADMIN | Occupancy of usable bays, per floor, reserved bays in use, oldest waiting request |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5106) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/parking
├── config        SecurityConfig (JWT filter chain, CORS), ClockConfig, RequiredSettings, DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, RequestIdFilter, JSON 401/403 handlers
├── controller    AuthController, HealthController, ParkingController (employee), AdminController
├── service       ParkingService (slots, requests, allocation, locking, dashboard), AuthService, LoginAttemptService
├── repo          UserRepository (row lock), SlotRepository (row lock), ParkingRequestRepository, ParkingAllocationRepository
├── entity        User, ParkingSlot, ParkingRequest, ParkingAllocation, Role, SlotStatus, RequestStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components (ui kit, parts, dialogs) · pages · format.ts (tested helpers) · config.ts (branding, nav)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Lists are paged and searched in SQL (ids first, then the rows), and queue places come from one query for the ids of the pending requests. Tables are created by Hibernate: `users`, `parking_slots` (unique code), `parking_requests` (employee, vehicle, status, decision, slot, requests passed over) and `parking_allocations` (slot, employee, vehicle, released-at, who and why, moved-from).

## Tests

```bash
cd backend
./mvnw test        # 58 tests on in-memory H2 (no MySQL needed): locked slots, reserved bays, queue, moves, paging, history, roles, parallel approvals and moves
cd ../frontend
npm test           # 9 unit tests for the display helpers
npm run e2e        # 45 browser tests in Edge: every flow, WCAG 2.2 AA (axe) in light and dark, layout at 390, 768, 1024 and 1440 px, keyboard and dialogs
```

`npm run e2e` starts its own backend on in-memory H2 (ports 8106 and 5106 must be free) and never touches MySQL.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Parking.postman_collection.json
```

It runs 96 requests (152 assertions). It registers fresh employees and creates uniquely coded slots on floors 7 and 8 each run, so it can be run many times. You can also import the file into the Postman app.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

## Known limitations

Recorded when the project was closed; none of these are built.

- One vehicle per employee. No time-limited or hourly bookings, shared slots, visitor passes, EV or accessible bays with eligibility, fees, plate recognition, notifications or importing employees: these need business rules the use case does not give.
- An employee cannot ask to move; the admin moves them.
- The list pages do not know their total, so they show Previous and Next rather than page numbers.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- New columns (`skipped_ahead`, `release_reason`, `moved_from`) are added by Hibernate (`ddl-auto=update`); check them on your own MySQL after the first start.
