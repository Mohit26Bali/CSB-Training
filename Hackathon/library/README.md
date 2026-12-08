# Library Book Reservation and Issue System

Members search the catalogue and reserve books; librarians hand them over, take them back, charge late fines and manage the stock. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `library_desk` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8116)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5116)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5116>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `librarian` | `librarian123` | LIBRARIAN |
| `ramesh.pillai` | `librarian123` | LIBRARIAN |
| `aarav.sharma` (one overdue book, one reservation) | `member123` | MEMBER |
| `diya.patel`, `rohan.mehta`, … (25 members) | `member123` | MEMBER |

## Features

- **Member:** search the catalogue by title, author or ISBN, filter by category or "only books I can reserve now", 20 books at a time; reserve a copy; cancel a reservation; a shelf that puts what needs action first (overdue books with the fine so far, reservations waiting at the desk), then books on loan, then a history a page at a time.
- **Librarian:** a desk with the work in the order it needs doing: reservations waiting longest, overdue books, stock by category; a list of reservations and loans (to hand over, overdue, on loan, returned, cancelled) with search and paging; issue a reserved book (due in 14 days) and **cancel a reservation** (the member sees who and why); a flag on a reservation whose member has a book overdue (a warning only: the desk decides); take a book back (a late fine of 5 rupees a day is **recorded**; payment is not tracked); add books and change their details and number of copies.
- Due-date calculation, overdue indicator and category search (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| A book with no free copy cannot be reserved (reserved and issued copies are both held) | `409` |
| A member cannot reserve the same book twice while a reservation or loan of it is active | `409` |
| A member can hold at most 3 books (reserved or on loan) and cannot reserve while they have an overdue book | `400` |
| Returned and cancelled books free their copy straight away. The librarian can cancel a reservation that was never collected | automatic |
| "Today" for due dates and fines is read in the library's time zone (`APP_TIMEZONE`, default `Asia/Kolkata`) | automatic |
| Only a reservation can be cancelled, only by its owner; only a reservation can be issued; only an issued book can be returned | `409` / `403` |
| Due date is 14 days after issue; each day late costs 5 rupees, charged when the book is returned | configurable in `application.properties` |
| ISBN must be 10 or 13 digits with a correct check digit, and unique; the publication year cannot be later than next year; a category typed in another spelling joins the existing one; the number of copies cannot be lowered below those reserved or on loan | `400` field error |
| Only librarians manage books and loans; only members reserve | `403` |

**Concurrency:** every change to a book's copies takes a row lock on the book (under `READ_COMMITTED`) and the member's own limit is counted under a lock on the member, so when many members go for the last copy exactly one gets it, a double click reserves once, five parallel reservations by one member stop at the limit of 3, and two desks cannot issue the same reservation. The tests check all four with parallel threads.

Book covers are drawn by the front end (colour by category, title and author), so no cover images are stored.
Availability is worked out from the loans table (total copies minus reserved and issued), never stored, so it cannot drift.

## API

All endpoints except login and register need `Authorization: Bearer <token>`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/books?search=&category=&availableOnly=&page=&size= | any | Catalogue with availability and own reservation, by title. `page` (from 0) and `size` (1 to 100) are optional; without them every match is returned |
| GET | /api/books/categories | any | Categories |
| POST | /api/loans | MEMBER | Reserve `{bookId}` |
| GET | /api/loans/my?status=&scope=&page=&size= | MEMBER | Own reservations and loans, newest first. `scope`: `all` (default), `active` or `history` |
| DELETE | /api/loans/{id} | MEMBER | Cancel own reservation |
| GET | /api/librarian/loans?status=&search=&overdueOnly=&oldestFirst=&page=&size= | LIBRARIAN | All reservations and loans, newest first. `overdueOnly`: issued books past their due date, longest first. `oldestFirst`: longest-waiting reservation first. A reservation carries `daysWaiting` and `memberHasOverdue` |
| PUT | /api/librarian/loans/{id}/issue | LIBRARIAN | Hand over a reserved book |
| PUT | /api/librarian/loans/{id}/cancel | LIBRARIAN | Cancel a reservation, `{reason?}` in the body (the member sees it) |
| PUT | /api/librarian/loans/{id}/return | LIBRARIAN | Take a book back (records any fine) |
| POST | /api/librarian/books | LIBRARIAN | Add a book `{title, author, isbn, category, description?, publishedYear?, totalCopies}` |
| PUT | /api/librarian/books/{id} | LIBRARIAN | Edit a book |
| GET | /api/librarian/dashboard | LIBRARIAN | Counts, overdue list, longest-waiting reservations, stock by category. `finesCharged` (also `finesCollected`, its older name) is the sum of fines recorded at return |
| GET | /api/health | public | `{"status":"UP"}` |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5116) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/library
├── config        SecurityConfig (JWT filter chain, CORS), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    AuthController, BookController (member), LibrarianController
├── service       LibraryService (catalogue, reservations, issue and return, fines, dashboard), AuthService, LoginAttemptService
├── repo          UserRepository (row lock), BookRepository (row lock), LoanRepository
├── entity        User, Book, Loan, Role, LoanStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · index.css (design tokens)
                  devAccounts.ts (demo logins, development builds only)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Data processing in the services uses Java Streams. Tables are created by Hibernate: `users`, `books` (unique ISBN, total copies) and `loans` (book and member FKs, status, due date, fine).

## Tests

```bash
cd backend
./mvnw test        # 47 tests on in-memory H2 (no MySQL needed): search, reservation rules and limits, issue and return, fines, books, dashboard, roles, parallel reservations
```

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Library.postman_collection.json
```

It runs 49 requests (74 assertions). It registers fresh members and adds a uniquely titled book each run, so it can be run many times. You can also import the file into the Postman app.

Front end:

```bash
cd frontend
npm test           # 6 unit tests: words, dates, rupees
npm run e2e        # 31 browser tests (below)
npm run lint
npm run build      # type-check and production build
```

**Browser tests** (`frontend/e2e`, Playwright, using the Edge or Chrome already on your machine; set `PW_CHANNEL=chrome` for Chrome).
`npm run e2e` starts its own backend on in-memory H2 with the demo data (no MySQL, no credentials) and the Vite dev server, so ports
8116 and 5116 must be free. It covers reserving and cancelling, a book with no free copy, the dash search, a reservation released by the
desk, handing over and taking back, the overdue warning, a book added with a checked ISBN, paging, layout at 390, 768, 1024 and 1440 px
(no sideways scroll, nothing under 44 px to tap), accessibility (axe, WCAG 2.2 AA, light and dark) and dialog and keyboard use.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

## Front-end design

**This project's front end is hand-built.** Do not run `../tools/apply_look.py` or `apply_theme.py` on it: they would overwrite the design
with the generator's template look. Colours are semantic tokens in `src/index.css`; fonts are bundled; controls are at least 44 px;
dialogs keep focus inside, and forms do not close on a stray click. Book covers are drawn by the front end, so no cover images are stored.

## Images

The login-page photos in `frontend/public/hero` come from [Pexels](https://www.pexels.com) (free licence)
and were downloaded with `../tools/fetch_images.py` using `images.json` (needs `PEXELS_API_KEY`).

## Known limitations

The project is closed after Phases 0 to 2 of the review in `docs/review`. Phases 3 and 4 were **skipped** (decided 2026-12-08), so these remain.

**Features that would need business decisions (Phase 3):**

- A reservation does not expire on its own; the desk or the member cancels it. The desk list shows how long each has waited.
- The desk is warned, not stopped, when it issues a book to a member who has a book overdue.
- Fines are recorded at return and grow without a ceiling; payment, waiving and a cap are not modelled.
- No renewals, no waiting queue for books that are all out, no lost or damaged state, and a book cannot be withdrawn from the catalogue.
- One loan period and one limit for every member; no notifications.
- Anyone can register as a member.

**Quality work not done (Phase 4):**

- Tables are managed by Hibernate (`ddl-auto=update`); there are no migrations, and the new cancellation columns and indexes have only been exercised on H2.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- Login throttling is in memory, so it resets on restart; registration has no rate limit.
- No Docker setup and no automated builds.
