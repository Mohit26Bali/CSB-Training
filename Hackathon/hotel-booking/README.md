# Hotel Room Booking System

Guests search rooms by dates, type and party size, see the price for the stay and request a booking; the hotel confirms or cancels, sees a month calendar of every room and a dashboard of occupancy and revenue. Spring Boot REST API with JWT security, plus a React front end with room photos.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `hotel_booking` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8108)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5108)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5108>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `hoteladmin` | `admin123` | HOTEL_ADMIN |
| `reception` | `admin123` | HOTEL_ADMIN |
| `aarav.sharma` (an upcoming confirmed stay in room 302, a past stay, a pending request and a cancelled one) | `customer123` | CUSTOMER |
| `diya.patel`, `rohan.mehta`, … (30 guests) | `customer123` | CUSTOMER |

## Features

- **Guest:** search free rooms for check-in and check-out dates with type and guests, see nights and the total for the whole stay, request a booking, follow upcoming and past bookings (20 at a time) and cancel one free of charge until the day before check-in, with that day named.
- **Hotel:** a booking queue (waiting first) where each request shows **who else asked for the same room and nights** and any confirmed stay already in the way, confirm and cancel-with-reason, a month calendar with a list of the stays under it, room management (add, edit, change price, close a room) and a dashboard with tonight's occupancy, arrivals, departures, what is booked and what is completed this month, and a split by room type.
- Room photos by type, price calculation and occupancy statistics (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| Check-in cannot be in the past and check-out must be after check-in; a stay is at most 30 nights | `400` field errors on `checkIn` / `checkOut` |
| The number of guests must fit the room | `400` field error on `guests` |
| A room cannot be booked for dates that overlap a confirmed stay (check-out day is free for the next guest) | `409` |
| A guest cannot hold two live bookings on overlapping nights, **in any room**; the refusal names the booking in the way. Back-to-back stays are fine | `409` |
| Confirming a booking automatically releases other pending requests for the same room and overlapping dates, with a reason | `autoCancelled` count in the response |
| A guest can cancel only their own booking, and only before the check-in day; the hotel must give a reason | `403` / `409` / `400` |
| A booking can be confirmed or cancelled only while in the right status | `409` |
| Room numbers are unique; a room with upcoming or current bookings cannot be closed, and its capacity and type cannot be changed below what those bookings need | `400` |
| "Today" for check-in, check-out and cancellation is read in the hotel's time zone (`APP_TIMEZONE`, default `Asia/Kolkata`) | automatic |
| Closed rooms are hidden from searches and cannot be booked | `400` |

**Concurrency:** booking, confirming and cancelling take a row lock on the room (under `READ_COMMITTED`, and before loading the booking so no stale copy is used), so two guests cannot both get the same room for the same night, and the hotel confirming while a guest cancels ends in one consistent state. The tests check this with parallel threads.

Room photos are looked up by room type (`/rooms/<type>-1.jpg`); a room without one falls back to a coloured panel.
No payment is taken: a confirmed booking is the end of the flow.

## API

All endpoints except login and register need `Authorization: Bearer <token>`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/rooms/available?checkIn=&checkOut=&type=&guests=&maxPrice= | any signed-in user | Rooms free for the stay with nights and total price |
| GET | /api/rooms/types | any signed-in user | Room types |
| POST | /api/bookings | CUSTOMER | Request a booking `{roomId, checkIn, checkOut, guests, specialRequests?}` |
| GET | /api/bookings/my?status=&scope=&page=&size= | CUSTOMER | Own bookings, newest first. `scope`: `all` (default), `upcoming` (soonest first) or `past`. `page` (from 0) and `size` (1 to 100) are optional; without them every match is returned |
| POST | /api/bookings/{id}/cancel | CUSTOMER | Cancel own booking before the check-in day, `{reason?}` in the body |
| DELETE | /api/bookings/{id}?reason= | CUSTOMER | The same, with the reason in the URL (kept for older clients) |
| GET | /api/health | public | `{"status":"UP"}` |
| GET | /api/admin/rooms | HOTEL_ADMIN | All rooms |
| POST | /api/admin/rooms | HOTEL_ADMIN | Add a room |
| PUT | /api/admin/rooms/{id} | HOTEL_ADMIN | Edit a room, change its price or close it |
| GET | /api/admin/bookings?status=&roomId=&search=&page=&size= | HOTEL_ADMIN | Booking queue, pending first. Pending rows carry `rivals` (other pending requests for the same room and nights) and `conflictsWith` (a confirmed stay in the way) |
| PUT | /api/admin/bookings/{id}/confirm | HOTEL_ADMIN | Confirm and release rival requests |
| PUT | /api/admin/bookings/{id}/cancel | HOTEL_ADMIN | Cancel with a reason `{reason}` |
| GET | /api/admin/calendar?month=YYYY-MM | HOTEL_ADMIN | Stays per room for a month |
| GET | /api/admin/dashboard | HOTEL_ADMIN | Occupancy, arrivals, departures, `bookedThisMonth` (also `revenueThisMonth`, its older name), `completedThisMonth`, by type |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5108) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/hotel
├── config        SecurityConfig (JWT filter chain, CORS), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    AuthController, GuestController, AdminController
├── service       HotelService (search, booking, confirmation, cancellation, rooms, calendar, dashboard), AuthService, LoginAttemptService
├── repo          UserRepository, RoomRepository (row lock), BookingRepository (overlap queries)
├── entity        User, Room, Booking, Role, RoomType, BookingStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · index.css (design tokens)
                  devAccounts.ts (demo logins, development builds only)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Data processing in the services uses Java Streams. Tables are created by Hibernate: `users`, `rooms` (unique number, type, price, capacity, amenities, active) and `bookings` (room and guest FKs, stay dates, nights, total, status, who confirmed or cancelled and why).

## Tests

```bash
cd backend
./mvnw test        # 46 tests on in-memory H2 (no MySQL needed): search and date rules, booking, overlaps, back-to-back stays, confirmation releasing rivals, cancellation rules, room management, calendar, dashboard, roles, parallel bookings
```

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Hotel.postman_collection.json
```

It runs 51 requests (85 assertions). It registers a fresh guest, creates a uniquely numbered suite and books dates about five months ahead, so it can be run many times. You can also import the file into the Postman app.

Front end:

```bash
cd frontend
npm test           # 7 unit tests: dates, the cancel deadline, the month grid
npm run e2e        # 30 browser tests (below)
npm run lint
npm run build      # type-check and production build
```

**Browser tests** (`frontend/e2e`, Playwright, using the Edge or Chrome already on your machine; set `PW_CHANNEL=chrome` for Chrome).
`npm run e2e` starts its own backend on in-memory H2 with the demo data (no MySQL, no credentials) and the Vite dev server, so ports
8108 and 5108 must be free. It covers searching and booking, cancelling, a second room for the same nights, a room that is taken,
the hotel seeing rival requests and releasing them, cancelling with a reason, a room that cannot be made too small, paging, layout at
390, 768, 1024 and 1440 px (no sideways scroll, nothing under 44 px to tap), accessibility (axe, WCAG 2.2 AA, light and dark) and dialog
and keyboard use.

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

The project is closed after Phases 0 to 2 of the review in `docs/review`. Phases 3 and 4 were **skipped** (decided 2026-12-08), so these remain.

**Features that would need business decisions (Phase 3):**

- No payments, taxes or rate plans; the price is nights times the room's nightly price, fixed when the request is made. No weekend or seasonal prices, deposit or minimum stay.
- A pending request does not expire; there is no limit on how many requests a guest may send or how far ahead a stay may be booked.
- When two guests ask for one room, the hotel chooses; confirming one releases the other automatically, and the released guest is not notified.
- Cancellation is free for every guest and room until the day before check-in; there is no fee, and a guest cannot cancel on the check-in day.
- No notification when a request is confirmed or released.
- "Booked this month" counts confirmed stays that check in this month, including those still to come; money received is not tracked.

**Quality work not done (Phase 4):**

- Tables are managed by Hibernate (`ddl-auto=update`); there are no migrations, and the new indexes have only been exercised on H2.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- Login throttling is in memory, so it resets on restart; registration has no rate limit.
- No Docker setup and no automated builds.
