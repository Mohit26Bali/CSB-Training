# Online Course Enrollment and Approval System

Employees browse internal training courses and request a seat. Administrators create and manage courses and
approve or reject requests, while course capacity is enforced. Spring Boot REST API plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 running on `localhost:3306`.

```bash
# one-time: create the database (use your own MySQL login; it asks for the password)
mysql -u"$DB_USERNAME" -p -e "CREATE DATABASE IF NOT EXISTS course_enrollment"

# terminal 1: backend  (http://localhost:8120)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5120)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5120>. The sun/moon button (top right) switches between light and dark mode; it follows your
operating system setting until you choose, then remembers your choice. On first start the backend creates the tables.

`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `admin` | `admin123` | ADMIN |
| `employee1` … `employee4` | `employee123` | EMPLOYEE |
| `aarav.sharma`, `diya.patel`, `rohan.mehta`, … (30 employees in total) | `employee123` | EMPLOYEE |

The seed also creates 16 courses with pictures and a spread of pending, approved and rejected requests.
Seeding is idempotent, and happens only with the `dev` profile or `SEED_DEMO_DATA=true`.

## Technology

| Area | Choice |
|---|---|
| Backend | Java 17, Spring Boot 4.1, Spring MVC (`@RestController`, DTOs), Maven wrapper |
| Persistence | Spring Data JPA / Hibernate, MySQL 8 |
| Security | Spring Security, stateless JWT bearer tokens, BCrypt, role-based authorization (URL rules and `@PreAuthorize`) |
| Validation | Bean Validation on requests plus business rules in the services |
| Front end | React 19, TypeScript, Vite, React Router, TanStack Query, Axios, Tailwind CSS |
| Tests | JUnit 5, MockMvc, H2 in memory (no MySQL needed), Postman CLI collection |

## Architecture

```
React (Vite) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
com.hackathon.enrollment
├── config        SecurityConfig (filter chain, CORS, BCrypt), DataInitializer (demo data)
├── security      JwtService, JwtAuthenticationFilter, JSON 401/403 handlers
├── controller    Auth, Course, Enrollment, AdminCourse, AdminEnrollment, AdminDashboard
├── service       AuthService, LoginAttemptService, CourseService, EnrollmentService, DashboardService
├── repo          JpaRepository interfaces (row-locking queries for capacity)
├── entity        User, Course, Enrollment, EnrollmentEvent, Role, EnrollmentStatus
├── dto           request/response objects, ErrorResponse (with per-field errors)
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src
├── api           typed Axios client and endpoint functions
├── auth          AuthContext (session, expiry), RequireRole route guard
├── components    Layout, AuthShell (animated login panel), Toast, shared UI
└── pages         LoginPage, RegisterPage, employee/*, admin/*
```

Controllers handle HTTP only, services hold every business rule, repositories only query.
Lists are filtered, searched, sorted and paged in SQL.

## Database

| Table | Notes |
|---|---|
| `users` | `username` UNIQUE, BCrypt `password`, `role` (`ADMIN` / `EMPLOYEE`), `enabled` |
| `courses` | `title`, `description`, `category`, `image_url`, `capacity`, `active`, `start_date`, `enrollment_deadline`, `created_at` |
| `enrollments` | FKs to user and course, `status`, `requested_at`, `decided_by`, `decided_at`, `reason`, **UNIQUE (`user_id`, `course_id`)** |
| `enrollment_events` | what happened to each request: status, who, why, when |

Tables are created and updated by Hibernate (`ddl-auto=update`).

## Authentication

`POST /api/auth/login` returns a JWT valid for 60 minutes. Send it as `Authorization: Bearer <token>` on every
other request. The user is re-read from the database on each request, so disabling an account takes effect at once.

| Situation | Response |
|---|---|
| Missing, invalid or expired token; wrong password | `401` |
| Valid login but wrong role | `403` |
| 5 failed logins for a username | `429` for 15 minutes |

Self-registration always creates an EMPLOYEE; a `role` in the request is ignored.

## API

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | `/api/health` | public | Is the app up |
| POST | `/api/auth/login`, `/api/auth/register` | public | Log in; create an employee account |
| GET | `/api/courses?search=&category=`, `/api/courses/categories` | any | Browse active courses |
| POST, DELETE | `/api/enrollments`, `/api/enrollments/{id}` | EMPLOYEE | Ask for a seat; withdraw |
| GET | `/api/enrollments/my`, `/{id}/history` | EMPLOYEE | Own requests and their history |
| GET, POST, PUT, DELETE | `/api/admin/courses`, `/{id}` | ADMIN | Manage courses |
| GET, POST | `/api/admin/courses/{id}/roster`, `/{id}/reject-pending` `{reason}` | ADMIN | Roster; reject all with a reason |
| GET, POST | `/api/admin/enrollments` | ADMIN | List and search requests; enroll someone `{courseId, username}` |
| PUT | `/api/admin/enrollments/{id}/approve`, `/reject`, `/remove`, `/completion` | ADMIN | Decide, remove (with reason), record attendance |
| GET | `/api/admin/enrollments/{id}/history`, `/api/admin/dashboard` | ADMIN | History; overview |

Lists take optional `page` (from 0) and `size` (1 to 100). Errors share one shape, with each bad field listed.

## Business rules

| Rule | Result |
|---|---|
| A person cannot be on the same course twice; after a rejection or cancellation they may ask again | `409` / allowed |
| A full course (or one with people waiting) puts a new request on the waiting list; a freed seat moves the first to pending | `WAITLISTED` |
| Approval never goes past capacity | `409` |
| No requests after the deadline or once the course has started; the deadline cannot be after the start | `400` |
| Rejecting or removing needs a reason, which the employee sees | `400` field error |
| An employee may withdraw a pending or waiting request, or an approved seat before the course starts | `409` otherwise |
| Closing a course cancels every pending and waiting request | automatic |
| Completed or absent can be recorded once the course has started (or has no start date) | `400` / `409` |
| Inactive courses accept nothing; capacity cannot go below the seats taken; titles are unique | `400` / `409` |

Every change that can move a seat locks the course row first, under `READ_COMMITTED`. Each request keeps a history of what happened, by whom and why.

**Enums are stored as text.** On MySQL, Hibernate creates a plain enum field as a native `ENUM` column and never alters it, so the new statuses (`WAITLISTED`, `CANCELLED`, `COMPLETED`, `ABSENT`) would be refused on an existing database. `SchemaUpgrade` converts old columns once, on start. **Check it on a copy of your real database first**: it could only be tested here against H2.

## Tests

```bash
cd backend
./mvnw test        # 37 tests on in-memory H2 (no MySQL needed)

cd frontend
npm test           # 5 unit tests
npm run e2e        # 32 browser tests in Edge/Chrome: both roles, 4 screen sizes, axe WCAG 2.2 AA in light and dark, 44 px targets, keyboard
```

`npm run e2e` starts its own backend on port 8120 (in-memory H2 with the demo data) and Vite on 5120, so both must be free. `SHOTS=1 npx playwright test screenshots` refreshes the pictures.

With the backend running, `postman collection run docs/postman/CourseEnrollment.postman_collection.json` runs 55 requests (91 assertions).

Ports are 8120 (API) and 5120 (web), moved from 8080 and 5173 so this app no longer clashes with others. `APP_TIMEZONE` (default `Asia/Kolkata`) sets the zone for deadlines and start dates.

## Configuration

Environment variables override the defaults in `application.properties`:

| Variable | Default |
|---|---|
| `DB_URL` | `jdbc:mysql://localhost:3306/course_enrollment` |
| `DB_USERNAME` / `DB_PASSWORD` | required (the `dev` profile defaults the user to `root`) |
| `JWT_SECRET` | required, 32+ characters (the `dev` profile supplies a public development value) |
| `SEED_DEMO_DATA` | `false`; `true` creates the demo accounts and data |
| `CORS_ORIGINS` | `http://localhost:5120` |

## Images

The course pictures in `frontend/public/course-images` come from [Pexels](https://www.pexels.com) (free licence), downloaded with `tools/fetch_course_images.py` (in the Hackathon folder, needs `PEXELS_API_KEY`). There are no other photos: the pages use type and colour, with self-hosted fonts.

## Known limitations

- Login throttling is kept in memory, so it resets when the server restarts and is per server instance.
- The front end is run with the Vite dev server; it is not bundled into the Spring Boot jar.
- The JWT lives in `sessionStorage` (per tab). That is simple, but a production system would use an httpOnly cookie.
