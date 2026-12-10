# Referral portal: audit (Stages 1 to 4)

Read-only. No project file was changed (only this `docs/review/` folder was added). The backend ran on a throwaway in-memory H2 database with the project's demo data (no MySQL, no real credentials). Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `RECRUITER` |
| Entities | `User`, `Job` (title, department, location, description, skills, status), `Referral` (candidate name, email, phone, resume link, note; status, one recruiter note) |
| Flow | job DRAFT, PUBLISHED, CLOSED; referral SUBMITTED, SCREENING, INTERVIEW, SELECTED, or REJECTED |
| Tests | 28 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; employees see only their own referrals; role checks; one candidate per job holds (database constraint); two recruiters advancing one referral had exactly one winner in 10 of 10 tries; resume links must be http(s) |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **Everything a recruiter writes is shown to the referring employee**, with the recruiter's username. There is nowhere to write a private note about a candidate. | a note "do not tell referrer" was returned by `/referrals/my` |
| C2 | **No history, and notes are lost.** The next stage change replaces the note, with nothing if none is given. | note "Strong CV" became empty after the next move |
| C3 | **A job accepts at most as many skills as fit in 300 characters**, although 12 skills of 30 are allowed; beyond that the error is meaningless. | 409 "The request conflicts with existing data" |
| C4 | **A referral can slip in while a job is being closed:** referring reads the job without locking it. | from the code; closing locks the row, referring does not |
| C5 | A phone number of punctuation only is accepted. | `(((((((` returned 201 |
| C6 | The employee cannot withdraw a referral. | 404 |
| C7 | The candidate's agreement to be referred is never asked, though their name, email and phone are stored. | no field |
| C8 | A job has no number of openings; it stays published however many are selected. | three selected, still PUBLISHED |
| C9 | Recruiters are not told that the same person was referred for other jobs. | no field |
| C10 | A rejection needs no explanation. | note optional |
| C11 | Times follow the server's clock with no time zone. | `LocalDateTime.now()` |

### Scale and operations

| # | Finding |
|---|---|
| S1 | **Nothing is paged:** `size=2` returned all 32. The recruiter's referrals page is 10,267 px tall on a phone, an employee's 7,124 px. |
| S2 | Lists, counts and the dashboard load every referral and filter in Java. |
| O1 | No health endpoint, no `X-Request-Id`. |
| O2 | Enum columns are native `ENUM`s on MySQL; a new status (for C6) would be refused on an existing database unless mapped as text first. |
| O3 | In-memory login throttling and `sessionStorage` JWT (unchanged). |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos** on sign-in and as banners (8 images). | `public/hero`, `public/banner` |
| F2 | **Tap targets** under 44 px: 75 on referrals, 74 on vacancies, 20 on jobs. | measured |
| F3 | **Contrast failures:** 38 on "My referrals", 35 on the recruiter's referrals, 31 in dark mode. | axe, WCAG 2.2 AA |
| F4 | **Demo passwords are in the production bundle.** | built and searched |
| F5 | Fonts are loaded from Google at run time. | `index.html` |
| F6 | No front-end or browser tests. | |

Passes: no console errors, no sideways scrolling at 1440, 768 or 390 px.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | What does the referrer see (C1)? | Two separate fields: a message to the referrer, and a private note only recruiters see. Notes already stored stay visible, as they are today |
| Q2 | History (C2)? | Every stage change recorded with who, when, message and private note |
| Q3 | Withdrawing (C6)? | The referrer may withdraw any unfinished referral |
| Q4 | Referring again? | After a withdrawal, yes (the same record starts again); after a rejection, no, for that job |
| Q5 | Same person, other jobs (C9)? | Shown to recruiters only |
| Q6 | Candidate consent (C7)? | A required "the candidate agreed" tick, stored with the time. This adds a required field to the API |
| Q7 | Openings (C8)? | A job has a number of openings (default 1); it closes by itself when that many are selected |
| Q8 | Rejections (C10)? | Need a message to the referrer |
| Q9 | Resumes? | Allow a PDF upload (up to 5 MB, checked by content) as well as the link; the owner and recruiters can open it |
| Q10 | Photos (F1)? | Remove them |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`; history and private notes; withdraw; openings; consent; resume upload; the job lock when referring; the skills and phone checks; paging, filtering and counts in SQL.

**Phase 2, front end.** New design without photos; self-hosted fonts; paged lists with tabs and counts; a referral page with history and actions; 44 px targets, contrast fixed, no demo passwords in production; unit and Playwright tests.

**Phase 3.** README, completion report, screenshots, secret scan, local commit (no push).

**Risks.** Q6 and Q8 refuse requests that are accepted today, so the Postman collection and some tests change. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q10, or "use the proposed defaults") before changing any file.
