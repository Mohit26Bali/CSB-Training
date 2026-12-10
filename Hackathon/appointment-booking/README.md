# Appointment Booking System

Providers (doctors, a dentist, a physiotherapist, a counsellor, a nutritionist) publish slots; customers browse providers, pick an open time on a calendar and book; the provider confirms or cancels with a reason; an administrator manages the providers. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `appointment_booking` is created automatically. **No credentials are stored in this repository**: you give the app your own
MySQL password through an environment variable (ideally for a dedicated MySQL user rather than `root`).

```bash
# terminal 1: backend  (http://localhost:8120)
cd backend
# PowerShell:  $env:DB_PASSWORD = "your MySQL password"        bash:  export DB_PASSWORD="your MySQL password"
./run-dev.sh                    # Windows: run-dev.cmd     (= ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev)

# terminal 2: front end  (http://localhost:5120)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5120>. The sun/moon button switches between light and dark mode.
The `dev` profile uses a public development JWT key and **seeds demo users and sample data** (published passwords below), so use it on your own
machine only. Without the `dev` profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and seeds nothing unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `dr.mehta` (General physician; also `dr.rao`, `kavita.joshi`, `sanjay.kulkarni`, `ritu.bansal`) | `provider123` | SERVICE_PROVIDER |
| `aarav.sharma` (an upcoming confirmed appointment, a pending one, a past one and a cancelled one) | `customer123` | CUSTOMER |
| `diya.patel`, `rohan.mehta`, … (30 customers) | `customer123` | CUSTOMER |
| `admin` | `admin123` | ADMIN |

## Features

- **Customer:** search providers, see only bookable times, book with an optional note, move or cancel, accept a new time the provider proposes, follow upcoming and previous appointments, and read in-app notices.
- **Provider:** weekly hours that make the times for the coming weeks, single or bulk times, days away; a week calendar; a work queue with bulk confirm; move or cancel; record who came; own cancellation notice and public profile; dashboard and notices.
- **Administrator:** add and disable providers and manage their times, without seeing who booked or why.
- Light and dark mode, phone to desktop, keyboard friendly, checked with axe against WCAG 2.2 AA.

## Business rules

| Rule | Result |
|---|---|
| A slot cannot be double-booked: one live (pending or confirmed) appointment per slot. If the customer who holds it books it again (a double click, a retry) they get their own appointment back (`200`), not an error | `409` / `200` |
| Past slots cannot be booked; slots can only be created for the future, up to 60 days ahead, 15 to 180 minutes long and ending the same day | `400` field errors |
| A provider's slots cannot overlap (a slot may start exactly when another ends) | `409` |
| A customer cannot hold two live appointments at the same time, with any provider | `409` |
| Only the provider of a slot confirms or cancels its appointment, and must give a reason to cancel | `403` / `400` |
| Only a pending appointment can be confirmed, only a live one cancelled; a past appointment can be neither | `409` / `400` |
| A customer cancels only their own, any time before the start; inside the provider's notice period (default 2 hours) it is marked late | `403` |
| A time is booked at least 1 hour ahead | `400` |
| A customer holds at most 5 upcoming appointments, 2 with one provider | `409` |
| A request nobody answers expires after 24 hours, or 2 hours before the start if sooner, and the time is offered again | status `EXPIRED` |
| Either side can move an appointment until the notice period starts. A customer's move waits for the provider; a provider's waits for the customer. If it is not agreed in time it expires, and the old time is not held | `400` / `409` |
| After the start the provider records completed or no-show | `400` before then |
| Blocking a day withdraws its open times and cancels its appointments, telling the customers | |
| Disabling a provider stops their sign-in, hides them and cancels their upcoming appointments | |
| The booking note is erased 90 days after the appointment | |
| A slot holding a live appointment cannot be withdrawn | `409` |
| Self-registration creates customers only; providers are created by the administrator | role is ignored |

**Concurrency:** booking, confirming and cancelling take a row lock on the slot (under `READ_COMMITTED`, and before the appointment is loaded), booking also locks the customer, and slot creation locks the provider, so five customers racing for one slot make one appointment, one customer clicking two overlapping slots gets only one, and two requests creating the same window make one set of slots. The tests check all of this with parallel threads.

Provider pictures are looked up by speciality (`/providers/<speciality>.jpg`); without one the provider's initials are shown on a coloured disc.
Slot times are wall-clock times at the practice (a clinic's 10:00 is 10:00 for everyone). "Now" (is a slot in the past? is it inside the cancellation notice?) is read in the practice's time zone, `APP_TIMEZONE` (default `Asia/Kolkata`), whatever zone the server runs in. Every response carries an `X-Request-Id`, also on the log lines.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/providers?search= | any signed-in user | Providers with free slots in the next 14 days and the first free time |
| GET | /api/providers/{id}/slots?from=&days= | any signed-in user | Upcoming slots, each AVAILABLE or taken (no customer details) |
| GET | /api/health | public | `{"status":"UP"}` |
| POST | /api/appointments | CUSTOMER | Book `{slotId, reason?}`: `201` when created, `200` with the existing appointment when you already hold that slot |
| GET | /api/appointments/my?scope=&page=&size= | CUSTOMER | Own appointments. `scope` is `upcoming`, `previous` or `all`; `page` (from 0) and `size` (1 to 100) are optional and need `upcoming` or `previous`; without them every match is returned |
| POST | /api/appointments/{id}/cancel | CUSTOMER | Cancel before the start, `{reason?}` in the body |
| POST | /api/appointments/{id}/reschedule, /accept | CUSTOMER | Move `{slotId}`; accept a proposed time |
| DELETE | /api/appointments/{id}?reason= | CUSTOMER | The same, with the reason in the URL (kept for older clients) |
| GET | /api/provider/slots?from=&days= | SERVICE_PROVIDER | Own calendar with customers |
| POST | /api/provider/slots | SERVICE_PROVIDER | One slot `{date, startTime, minutes}` |
| POST | /api/provider/slots/bulk | SERVICE_PROVIDER | Many slots `{date, fromTime, toTime, minutes}` (all or nothing) |
| DELETE | /api/provider/slots/{id} | SERVICE_PROVIDER | Withdraw an unbooked slot |
| GET | /api/provider/appointments?status=&date=&search=&page=&size= | SERVICE_PROVIDER | Own appointments, pending first. Filtering and paging happen in SQL; without `page`/`size` every match is returned |
| PUT | /api/provider/appointments/{id}/confirm | SERVICE_PROVIDER | Confirm |
| PUT | /api/provider/appointments/{id}/cancel | SERVICE_PROVIDER | Cancel with a reason `{reason}` |
| GET/PUT | /api/provider/profile | SERVICE_PROVIDER | Public profile and notice period |
| PUT | /api/provider/appointments/{id}/reschedule, /outcome | SERVICE_PROVIDER | Propose `{slotId}`; record `{outcome}` |
| GET/PUT, POST | /api/provider/hours, /hours/generate | SERVICE_PROVIDER | Weekly hours; make times `{weeks}` |
| GET, POST, DELETE | /api/provider/blocked, /blocked/{id} | SERVICE_PROVIDER | Days away `{date, reason}` |
| GET, POST | /api/notices, /api/notices/read | any signed-in user | Own notices |
| GET, POST | /api/admin/providers | ADMIN | List; add |
| PUT | /api/admin/providers/{id}/enabled | ADMIN | `{enabled}` |
| GET, POST, DELETE | /api/admin/providers/{id}/slots (and /bulk) | ADMIN | Manage times |
| GET | /api/provider/dashboard | SERVICE_PROVIDER | Today, to confirm, open slots, utilisation, 7 days, next appointments |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5120) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/appointment
├── config        SecurityConfig (JWT filter chain, CORS), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    AuthController, CustomerController, ProviderController
├── service       AppointmentService (providers, slots, booking, decisions, profile, dashboard), AuthService, LoginAttemptService
├── repo          UserRepository (row lock), ProviderRepository (row lock), SlotRepository (row lock), AppointmentRepository
├── entity        User, Provider, Slot, Appointment, Role, AppointmentStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · index.css (design tokens)
                  devAccounts.ts (demo logins, development builds only)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Data processing in the services uses Java Streams. Tables are created by Hibernate: `users`, `providers` (profile of a provider account), `slots` (provider FK, start, end, closed) and `appointments` (slot and customer FKs, status, reason, who confirmed or cancelled and why).

## Tests

```bash
cd backend
./mvnw test        # 70 tests on in-memory H2 (no MySQL needed): slot rules, bulk creation, browsing, booking, overlaps, notice period, provider decisions, search, profile, dashboard, roles, retried bookings, paging, the bounded dashboard, the practice clock, login throttling, parallel bookings and slot creation, and the booking rules above
```

Front end:

```bash
cd frontend
npm test           # 8 unit tests: dates, status words, time ranges, the cancellation deadline
npm run e2e        # 38 browser tests (below)
npm run lint
npm run build      # type-check and production build
```

**Browser tests** (`frontend/e2e`, Playwright, using the Edge or Chrome already on your machine; set `PW_CHANNEL=chrome` for Chrome).
`npm run e2e` starts its own backend on in-memory H2 with the demo data (no MySQL, no credentials) and the Vite dev server, so ports
8120 and 5120 must be free. It covers the customer flow (register, search, request, cancel, losing a race for a time, return after
sign-in), the provider's work (bulk confirm, cancel with a reason, adding and withdrawing times, paging, the waiting count), layout at
390, 768, 1024 and 1440 px (no sideways scroll, nothing under 44 px to tap), accessibility (axe, WCAG 2.2 AA, every page in light and
dark mode, and the booking dialog), and dialog and keyboard use.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Appointment.postman_collection.json
```

It runs 93 requests (141 assertions). It registers a fresh customer and creates slots three to eight weeks ahead in the early morning, then restores the profile it edits, so it can be run many times. You can also import the file into the Postman app.

## Configuration

Set these environment variables (see `application.properties`; the `dev` profile supplies local values for the first three):

| Variable | Needed | Meaning |
|---|---|---|
| `DB_USERNAME`, `DB_PASSWORD` | always (the dev profile defaults the user to `root`; you set the password) | MySQL account |
| `DB_URL` | optional | defaults to the local MySQL |
| `JWT_SECRET` | always outside the dev profile | 32+ characters; the app refuses to start without it |
| `CORS_ORIGINS` | optional | allowed browser origins, default `http://localhost:5120` |
| `APP_TIMEZONE` | optional | the practice's time zone, default `Asia/Kolkata` |
| `SEED_DEMO_DATA` | optional | `true` seeds the demo users and appointments (the dev profile does) |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | to get an administrator without demo data | created at startup if there is none; the password needs 12+ characters |

The booking numbers are `app.booking.*` and note retention is `app.privacy.note-retention-days` (0 keeps notes) in `application.properties`.

## Front-end design

**This project's front end is hand-built.** Do not run `../tools/apply_look.py` or `apply_theme.py` on it: they would overwrite the design
with the generator's template look.

Colours are semantic tokens in `src/index.css`; dark mode redefines the same tokens. Fonts (Fraunces and Hanken Grotesk) are bundled, so
no page asks another site for anything. Controls are at least 44 px, dialogs keep focus inside and do not close on a stray click, and
colour is never the only sign of a state. The demo logins appear on the sign-in page in development builds only.

## Images

The login-page photos in `frontend/public/hero` come from [Pexels](https://www.pexels.com) (free licence)
and were downloaded with `../tools/fetch_images.py` using `images.json` (needs `PEXELS_API_KEY`).

## Known limitations

- Notices are inside the app only: no email or SMS, and no waiting list.
- One location and time zone; no appointment types or fees; no public-holiday calendar.
- The provider calendar shows a time that has already passed today as "Open"; the server still refuses to book it.
- Registration has no rate limit; the booking note is stored as plain text until it is erased.
- Tables are managed by Hibernate (`ddl-auto=update`); there are no migrations. Indexes have been exercised on H2 only.
- A slot is open to everyone; a provider cannot restrict it to certain customers.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
