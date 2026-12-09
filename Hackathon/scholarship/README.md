# Scholarship Application Management System

Students browse scholarships and apply with their academic and financial details; administrators review the applications and approve or reject them with a reason. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `scholarship_mgmt` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8105)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5105)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5105>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `scholarship` | `admin123` | SCHOLARSHIP_ADMIN |
| `meena.krishnan` | `admin123` | SCHOLARSHIP_ADMIN |
| `aarav.sharma`, `diya.patel`, `rohan.mehta`, `ananya.iyer`, … (14 students) | `student123` | STUDENT |

## Features

- **Student:** scholarships as a list of what is open and what is closed, each with the amount, the deadline in words ("4 days left"), the criteria in plain words, the awards left and your own application state; apply with CGPA, family income, course, year and a statement, with a live score preview (a blank number is reported as required, never read as zero); **My applications** with the status, the score, the decision and its reason, what was awarded, **withdraw** while waiting, and **apply again** while the scholarship is open.
- **Administrator:** an overview (waiting with the oldest wait, approved, rejected, awarded so far, and each scholarship's awards); **Review** with status tabs, search (student, course, scholarship), a scholarship filter, **sort by score, newest or oldest**, paging, each application shown next to the criteria in words, one-at-a-time approval (with a confirmation when it does not meet the criteria, and blocked when no award is left) and **rejecting several at once with one reason**; create and edit scholarships (number of awards, locked criteria explained).
- Eligibility score, filtering by scholarship and application statistics (the case's bonus features).

## Business rules

| Rule | Result |
|---|---|
| A student cannot apply twice to the same scholarship (service check and a database unique constraint) | `409` |
| CGPA (0 to 10), family income, course, year (1 to 6) and a statement are all mandatory | `400` with a field error each |
| Closed (deadline passed) or hidden scholarships do not accept applications; the deadline day itself is still open | `400` |
| Only administrators approve or reject | `403` for students |
| Approving and rejecting both need a reason | `400` with a field error |
| A decided application cannot be decided again | `409` |
| Students see only their own applications; administrators cannot apply | `403` / filtered by user |
| Scholarship names are unique, ignoring case | `400` with a field error |
| An approval records the amount promised at that moment (`awardedAmount`), so changing a scholarship's amount later does not change what was awarded or the totals | automatic |
| Once anyone has applied, a scholarship's minimum CGPA and income ceiling cannot change (every application was scored under them); the amount, deadline, description, number of awards and the open switch can | `400` field error |
| A scholarship may have a number of awards (empty means no limit). Approving beyond it is refused; rejecting is always possible; the number cannot go below the awards given | `409` / `400` field error |
| Approving an application that does not meet the criteria is allowed; the response says so (`belowCriteria`) and the screen asks the administrator to confirm | `200` |
| A student can withdraw an application that is still waiting (optional reason) and apply again while the scholarship is open: the same application is reused, with the new details | `200` / `409` |
| A new scholarship cannot have a deadline in the past (editing is unchanged) | `400` field error |

**Concurrency:** applying twice at the same moment (a double click) creates one application, because the unique constraint settles the race and the loser gets a clear `409`; deciding takes a row lock under `READ_COMMITTED`, so two administrators cannot both decide the same application. The tests check both with parallel threads. Applying and deciding also lock the scholarship's row, so the number of awards can never be passed (two administrators approving the last award at once give it once) and the criteria cannot change under an application that is being scored. Times and "today" come from `app.timezone` (default `Asia/Kolkata`, or `APP_TIMEZONE`).

**Eligibility score (0 to 100):** up to 60 points for academics (CGPA ÷ 10 × 60) plus up to 40 for need (falling in a straight line from 40 at zero income to 0 at the scholarship's income ceiling). "Meets criteria" is separate: CGPA at or above the minimum and income at or below the ceiling. An application that does not meet the criteria can still be submitted; the administrator decides.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`.

Every list takes optional `page` (from 0) and `size` (1 to 100); without them the whole list comes back, as before. `search` ignores case and treats `%` and `_` as ordinary text. Every response carries an `X-Request-Id`, which also appears on the matching log lines.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | `{"status":"UP"}` |
| POST | /api/auth/login | public | Log in, returns a token |
| POST | /api/auth/register | public | Create an account (always the lowest role) |
| GET | /api/auth/me | any | Current user |
| GET | /api/programs | any | Active scholarships (open ones flagged), with awards left and, for a student, their own application status |
| POST | /api/applications | STUDENT | Apply `{programId, gpa, annualFamilyIncome, course, yearOfStudy, statement}` |
| GET | /api/applications/my?page=&size= | STUDENT | Own applications, newest first, with score and decision |
| POST | /api/applications/{id}/withdraw | STUDENT | Withdraw a waiting application; optional `{reason}` |
| GET | /api/admin/programs | SCHOLARSHIP_ADMIN | All scholarships with application counts |
| POST | /api/admin/programs | SCHOLARSHIP_ADMIN | Create a scholarship (`awards?` optional) |
| PUT | /api/admin/programs/{id} | SCHOLARSHIP_ADMIN | Edit (or hide with `active: false`); the criteria are locked once students have applied |
| GET | /api/admin/applications?programId=&status=&search=&sort=&page=&size= | SCHOLARSHIP_ADMIN | Applications; `sort` is newest (default), oldest or score |
| PUT | /api/admin/applications/{id}/approve | SCHOLARSHIP_ADMIN | Approve with `{reason}` |
| PUT | /api/admin/applications/{id}/reject | SCHOLARSHIP_ADMIN | Reject with `{reason}` |
| GET | /api/admin/statistics | SCHOLARSHIP_ADMIN | Totals, withdrawals, the oldest waiting application and per-scholarship statistics (awarded amounts are the recorded ones) |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5105) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/scholarship
├── config        SecurityConfig (JWT filter chain, CORS), ClockConfig, RequiredSettings, AwardBackfill, DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, RequestIdFilter, JSON 401/403 handlers
├── controller    AuthController, HealthController, ProgramController, ApplicationController (student), AdminController
├── service       ProgramService, ApplicationService (rules, statistics), EligibilityCalculator, AuthService, LoginAttemptService
├── repo          UserRepository, ScholarshipProgramRepository, ApplicationRepository (row lock)
├── entity        User, ScholarshipProgram, Application, Role, ApplicationStatus
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components (ui kit, parts, dialogs) · pages · format.ts (tested helpers) · config.ts (branding, nav)
```

Controllers handle HTTP only, services hold the business rules, repositories only query.
Lists are paged, searched and sorted in SQL (ids first, then the rows), and the statistics come from grouped SQL. Tables are created by Hibernate: `users`, `scholarship_programs` (unique name, optional number of awards) and `applications` (student and programme FKs, **UNIQUE (student, programme)**, eligibility and decision fields, the amount awarded, and withdrawal fields). Approved applications from before the award was recorded get the scholarship's current amount once, on the first start (`AwardBackfill`).

## Tests

```bash
cd backend
./mvnw test        # 54 tests on in-memory H2 (no MySQL needed): eligibility maths, recorded awards, locked criteria, award limits, withdrawals, sorting and paging, roles, statistics, parallel approvals and double clicks
cd ../frontend
npm test           # 12 unit tests for the display helpers and the score preview
npm run e2e        # 42 browser tests in Edge: every flow, WCAG 2.2 AA (axe) in light and dark, layout at 390, 768, 1024 and 1440 px, keyboard and dialogs
```

`npm run e2e` starts its own backend on in-memory H2 (ports 8105 and 5105 must be free) and never touches MySQL.

API walkthrough with the Postman CLI (backend must be running; the run is repeatable):

```bash
postman collection run docs/postman/Scholarship.postman_collection.json
```

It runs 76 requests (126 assertions). It registers fresh students, creates uniquely named scholarships and hides them at the end, so it can be run many times. You can also import the file into the Postman app.

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data).

## Upgrading an older MySQL database

On MySQL, Hibernate creates a plain enum field as a native `ENUM` column and never alters it, so the status `WITHDRAWN` (added when students could withdraw) would be refused on a database created before that change. The entities now map their enums as text, and `SchemaUpgrade` converts any old native-enum column (`applications.status`, `users.role`) to `varchar(30)` once, on start; on a new database it does nothing. It could only be tested here against H2 (the statements are unit-tested), so **try it on a copy of your database first**.

## Known limitations

Recorded when the project was closed; none of these are built.

- An application cannot be edited in place: a student withdraws it and applies again (while the scholarship is open).
- There is no document upload or verification of income or marks, interviews, ranking across scholarships, renewals, instalments, notifications, or a second reviewer. These need business rules the use case does not give.
- The eligibility score is a simple formula, not a machine-learned ranking. An application keeps the score and the "meets criteria" flag it was given when it was submitted, which is why the criteria are locked once students have applied.
- The list pages do not know their total, so they show Previous and Next rather than page numbers.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
- New columns (`awards` on scholarships; `awarded_amount`, `withdrawn_at`, `withdraw_reason`, `withdrawals` on applications) are added by Hibernate (`ddl-auto=update`); check them on your own MySQL after the first start.
