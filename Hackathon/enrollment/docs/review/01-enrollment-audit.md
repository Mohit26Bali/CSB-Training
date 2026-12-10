# Course Enrollment: audit (Stages 1 to 4)

Read-only. No project file was changed (`git status` shows only this new `docs/review/` folder). The backend ran on a throwaway in-memory H2 database with the project's demo data, on ports 8098 and 5198 because 8080 and 5173 were already in use on this machine. Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `ADMIN` |
| Entities | `User`, `Course` (title, description, category, image URL, capacity, active), `Enrollment` (user, course, status, requested and decided times, who decided) |
| Flow | an employee requests a seat (PENDING); an admin approves or rejects; an employee can cancel while pending |
| Tests | 21 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; capacity holds under parallel approvals (10 of 10 races for one seat: exactly one approved); cancel against approve never left a bad state (15 races); duplicate requests blocked by the service and a unique constraint; field validation including unsafe image URLs; role checks; login throttling; the original use case is preserved in `docs/original-usecase` |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **Courses have no dates.** No start date, no session, no enrollment deadline. People request a seat on a course with no "when", and requests are accepted for ever. | `Course` has no date fields |
| C2 | **No waiting list.** Requests are accepted on a full or nearly full course and then stay PENDING for ever; the admin can only reject them by hand. Nothing says who was first. | second request on a 1-seat course: 201; approval refused "full"; it stayed PENDING |
| C3 | **A seat can never be given back.** An employee cannot drop an approved course, and an admin cannot remove anyone, so a seat held by someone who left or cannot attend is lost. | drop approved: 409; admin cancel: 404 |
| C4 | **A rejection is final and silent.** No reason is stored (one sent with the request is ignored), and the employee can never ask for that course again, even when it has seats later. | reason field absent; re-request: 409 "already requested" |
| C5 | **Cancelling deletes the record.** The history of who asked and withdrew disappears. | cancelled request no longer listed |
| C6 | **Closing a course leaves its pending requests hanging.** They remain PENDING and cannot be approved; a separate "reject all" button must be remembered. | deactivated with one pending: still PENDING |
| C7 | **Nothing is recorded after approval**: no attendance or completion, so nobody can say who actually took the training. | no endpoint |
| C8 | Admins cannot enrol someone directly (mandatory training), and there is no roster for a course. | `POST /admin/enrollments` 405; roster 404 |
| C9 | Times come from the server's clock with no configured time zone. | `LocalDateTime.now()` |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: requests and courses ignore `page` and `size` (all 51 requests returned for `size=2`). The courses page is 6,677 px tall on a phone. |
| S2 | Courses are loaded in full and filtered in Java; the dashboard builds every course. |

### Operations and security

| # | Finding |
|---|---|
| O1 | No health endpoint, no `X-Request-Id`. |
| O2 | `spring.jpa.show-sql=true` in the main configuration, so every query is printed in any deployment. |
| O3 | The project uses the default ports 8080 and 5173, unlike the other hackathon apps, so it collides with anything else running (it did on this machine), and moving it needs a CORS change as well. |
| O4 | Enum columns are native `ENUM`s on MySQL; adding a status (waiting list, cancelled, completed) would be refused on an existing database unless they are mapped as text first (as in the other projects). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Decorative stock photos**: sign-in and page banners (8 images, about 1.8 MB). Course cards also use photos, but those are a feature (the admin sets an image per course). | `public/hero`, `public/banner` |
| F2 | **Tap targets** under 44 px: 59 on admin courses, 45 on requests, 22 on browse. | measured |
| F3 | **Demo passwords are in the production bundle.** | `LoginPage.tsx`, no development guard |
| F4 | Long unpaged pages (admin courses 6,271 px and browse 6,677 px on a phone). | measured |
| F5 | No front-end or browser tests; fonts loaded from Google. | |

Passes: no accessibility violations found by axe (WCAG 2.2 AA) on any page measured, including dark mode; no sideways scrolling; no console errors.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Course dates (C1)? | Optional start date and enrollment deadline; no requests after the deadline or once it has started |
| Q2 | Waiting list (C2)? | When full, a request joins a waiting list in order; a freed seat goes to the first in line as PENDING for the admin to approve |
| Q3 | Giving up a seat (C3)? | Employees may withdraw an approved seat before the start date; admins may remove someone with a reason |
| Q4 | Rejections (C4)? | A reason is required and shown; the employee may ask again later |
| Q5 | Keep cancelled requests (C5)? | Yes, as CANCELLED |
| Q6 | Closing a course (C6)? | Pending and waiting requests are cancelled automatically, with the reason shown |
| Q7 | Completion (C7)? | After the start date an admin marks each approved person completed or absent |
| Q8 | Direct enrollment and roster (C8)? | Admin can enrol someone (capacity still applies) and see each course's roster |
| Q9 | Photos (F1)? | Remove the banners and sign-in photos; keep course images |
| Q10 | Ports (O3)? | Move to 8120 and 5120 like the other apps (documented; local setups need the new URL) |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`, `show-sql` off; course dates; the waiting list, withdraw, remove, reject with reason, cancelled history, close-course cascade, completion, direct enrollment and roster; paging and filters in SQL. The existing course-then-enrollment locking stays; new parallel tests cover seat release against approval and waiting-list promotion.

**Phase 2, front end.** New design without decorative photos; paged course catalogue and admin tables; request queue with reasons; course roster with completion; 44 px targets; no demo passwords in production; unit and Playwright tests.

**Phase 3.** README, completion report, screenshots, secret scan, local commit (no push).

**Risks.** Q10 changes the URLs the project runs on. The waiting list changes what "request a seat" does on a full course. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q10, or "use the proposed defaults") before changing any file.
