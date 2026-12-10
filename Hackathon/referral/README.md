# Internal Job Referral Portal

Employees browse open positions and refer candidates; recruiters publish jobs, review referrals and move them through the hiring pipeline. Spring Boot REST API with JWT security, plus a React front end.

## Quick start

You need Java 17 (`JAVA_HOME` must point at it), Node 20+, and MySQL 8 on `localhost:3306`.
The database `job_referrals` is created automatically (no credentials are stored in the project; you supply your own).

```bash
# terminal 1: backend  (http://localhost:8109)
cd backend
./run-dev.sh                    # PowerShell: .\run-dev.cmd   (the dev profile)

# terminal 2: front end  (http://localhost:5109)
cd frontend
npm install                     # first time only
npm run dev
```

Open <http://localhost:5109>. The sun/moon button switches between light and dark mode.
`run-dev` uses the `dev` profile: a public development signing key and demo users with the published passwords below, so use it
on your own machine only. Set `DB_PASSWORD` to your own MySQL password first (the user is `root` unless you set `DB_USERNAME`).
Without the profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`, and creates no demo data unless `SEED_DEMO_DATA=true`.

### Demo logins

| Username | Password | Role |
|---|---|---|
| `recruiter` | `recruiter123` | RECRUITER |
| `anil.kapoor` | `recruiter123` | RECRUITER |
| `aarav.sharma`, `diya.patel`, `rohan.mehta`, `ananya.iyer`, … (12 employees) | `employee123` | EMPLOYEE |

## Features

- **Employee:** browse open roles (search, skill filter, pages); refer someone with their details, a resume link or PDF, and their agreement; tabs, search and pages over your referrals; a referral page with its history, the recruiter's messages, resume upload and withdraw.
- **Recruiter:** jobs as drafts, published and closed, with a number of openings; a paged referral list with counts per stage, job filter and search; move a referral one stage at a time with a message for the referrer and a private note; see where else the same person was referred; a dashboard that links into the list.
- Light and dark mode, phone to desktop, keyboard friendly, checked with axe against WCAG 2.2 AA.

## Business rules

| Rule | Result |
|---|---|
| Only PUBLISHED jobs accept referrals; drafts are invisible to employees | `400` |
| A candidate is referred once per job (email ignoring case), except again after a withdrawal | `409` |
| The referrer confirms the candidate agreed; the time is stored | `400` field error |
| SUBMITTED → SCREENING → INTERVIEW → SELECTED, one step at a time; REJECTED from any unfinished stage | `409` |
| A rejection needs a message to the referrer | `400` field error |
| The referrer may withdraw an unfinished referral; SELECTED, REJECTED and WITHDRAWN are final | `409` |
| A job closes by itself when its openings are filled; more cannot be selected, and it cannot be republished until openings are added | `409` |
| A resume upload is a PDF up to 5 MB, recognised by content; its owner and recruiters can read it | `400` field error |
| Private notes are only ever sent to recruiters; employees see only their own referrals | `404` / `403` |

**Concurrency:** referring and moving both lock the job first, then the referral, so a job cannot be closed or filled halfway through a referral, two selections cannot take the last opening, and two recruiters cannot move one referral. The tests run these in parallel.

A referral's number (REF-1042) is its id plus 1000.

## API

All endpoints except login, register and health need `Authorization: Bearer <token>`. Lists take `page` (from 0) and `size`.

| Method | URL | Role | Purpose |
|---|---|---|---|
| GET | /api/health | public | Is the service up |
| POST | /api/auth/login, /api/auth/register | public | Token; new accounts are always employees |
| GET | /api/auth/me | any | Current user |
| GET | /api/jobs?search=&skill= | any | Published jobs |
| GET | /api/jobs/skills | any | Skills of published jobs |
| POST | /api/referrals | EMPLOYEE | `{jobId, candidateName, candidateEmail, candidatePhone?, resumeUrl?, notes?, candidateConsent}` |
| GET | /api/referrals/my?status=&search= | EMPLOYEE | Own referrals |
| GET | /api/referrals/my/summary | EMPLOYEE | Count per stage |
| GET | /api/referrals/{id} | owner | Referral and history |
| POST | /api/referrals/{id}/withdraw | owner | `{reason?}` |
| POST, GET | /api/referrals/{id}/resume | owner | Upload the PDF as the raw request body; download |
| GET | /api/recruiter/jobs?status=&search= | RECRUITER | All jobs with counts |
| POST, PUT | /api/recruiter/jobs, /api/recruiter/jobs/{id} | RECRUITER | `{title, department, location, description, skills[], openings?}` |
| PUT | /api/recruiter/jobs/{id}/publish, /close | RECRUITER | Publish or close |
| GET | /api/recruiter/referrals?jobId=&status=&search= | RECRUITER | Referrals |
| GET | /api/recruiter/referrals/{id}, /{id}/resume | RECRUITER | History with private notes; the PDF |
| PUT | /api/recruiter/referrals/{id}/status | RECRUITER | `{status, note?, privateNote?}` |
| GET | /api/recruiter/dashboard | RECRUITER | Counts per stage and per job |

Errors share one shape, and validation errors list each bad field so the UI can mark the right input:

```json
{ "status": 400, "error": "Bad Request", "message": "...", "fieldErrors": { "field": "..." }, "timestamp": "..." }
```

## Architecture

```
React (5109) / Postman  ->  Controller  ->  Service  ->  Repository  ->  MySQL
```

```
backend/src/main/java/com/hackathon/referral
├── config        security, clock, schema upgrade, history backfill, demo data
├── security      JWT service and filter, request ids, JSON 401/403 handlers
├── controller    auth, jobs, referrals (employee), recruiter, health
├── service       JobService, ReferralService (pipeline, history, resumes, dashboard), AuthService, LoginAttemptService
├── repo          Spring Data repositories (row locks, paged queries, counts)
├── entity        User, Job, Referral, ReferralEvent, ResumeFile and the enums
├── dto           requests and responses, ErrorResponse
└── exception     GlobalExceptionHandler and the business exceptions
frontend/src      api (typed client) · auth (session, route guard) · components · pages · config.ts (branding, nav) · devAccounts.ts (development only)
```

Controllers handle HTTP only, services hold the business rules, repositories filter, page and count in the database. Hibernate creates the tables. On an existing MySQL database, old native `ENUM` columns are converted to text once at startup (**try this on a copy first**), and older referrals get a basic history.

## Tests

```bash
cd backend && ./mvnw test      # 44 tests on in-memory H2: pipeline, roles, history, openings, files, parallel changes
cd frontend && npm test        # unit tests
cd frontend && npm run e2e     # browser tests; starts its own H2 backend (ports 8109 and 5109 must be free), uses installed Edge
```

The browser tests cover both roles, four screen widths, keyboard use and axe (light and dark).

API walkthrough with the Postman CLI (backend must be running; the run is repeatable): 64 requests, 102 assertions.

```bash
postman collection run docs/postman/Referral.postman_collection.json
```

## Configuration

Environment variables override the defaults in `application.properties`:
`DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (32+ characters) are required: the app names any that is missing and stops. The `dev`
profile supplies a local user and signing key. Optional: `DB_URL`, `CORS_ORIGINS`, `SEED_DEMO_DATA` (`true` creates the demo data), `APP_TIMEZONE` (default `Asia/Kolkata`).

## Known limitations

- No notification emails and no referral bonus tracking.
- Uploaded resumes are stored in the database and are not virus-scanned.
- There is no way to delete a candidate's data on request.
- Login throttling is in memory, so it resets on restart.
- The JWT is kept in `sessionStorage`; a production system would use an httpOnly cookie.
