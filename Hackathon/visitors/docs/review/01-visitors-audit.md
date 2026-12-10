# Visitor management: audit (Stages 1 to 4)

Read-only. No project file was changed (only this `docs/review/` folder was added). The backend ran on a throwaway in-memory H2 database with the project's demo data (no MySQL, no real credentials). Screenshots are in `evidence/current-*.png`.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `SECURITY_ADMIN` |
| Entities | `User`, `Visit` (pass code, visitor name, phone, company, purpose, expected date and time, status, check-in and check-out times and guards) |
| Flow | EXPECTED, CHECKED_IN, CHECKED_OUT; the host may cancel while EXPECTED |
| Tests | 29 backend tests, all passing. No front-end or browser tests. |
| Already good | No default credentials; role checks; employees see only their own invitations; rows are locked, with tests for parallel check-ins and invitations; entry only on the expected date; no check-out before check-in |

## 2. Audit findings

### Correctness and business rules

| # | Finding | Evidence |
|---|---|---|
| C1 | **Security cannot register a walk-in.** Someone arriving without an invitation has no record at all. | `POST /api/security/visitors` 405 |
| C2 | **A forgotten check-out stays "inside" for ever**, with nothing to flag it; the count of people inside includes every earlier day. | from the code |
| C3 | **Security cannot refuse entry** or undo a wrong check-in. | `/refuse`, `/undo` 404 |
| C4 | **No history.** An invitation can be changed to a different person and date, and the same pass code stays, with no trace. | name and phone replaced, same pass code |
| C5 | The host is not told that the visitor has arrived, other than by opening the list. | no notice |
| C6 | Nothing records how the visitor was identified. | no field |
| C7 | A visit can be booked for any future date. | 31 December 9999 accepted |
| C8 | The duplicate rule compares the endings of numbers, so a different, shorter number can be refused. | `7654321` refused after `+919777654321` |
| C9 | "Today" follows the server's clock with no time zone. | `LocalDate.now()` |

### Scale and operations

| # | Finding |
|---|---|
| S1 | **Nothing is paged:** `size=2` returned all 10; a search across all days returned 50. The gate page is 3,315 px tall on a phone. |
| S2 | The gate list, search and statistics load every visit and filter in Java. |
| O1 | No health endpoint, no `X-Request-Id`. |
| O2 | Enum columns are native `ENUM`s on MySQL; a new status (for C3) would be refused on an existing database unless mapped as text first. |
| O3 | In-memory login throttling and `sessionStorage` JWT (unchanged). Visitors' names and phone numbers are kept indefinitely. |

### Front end

| # | Finding | Evidence |
|---|---|---|
| F1 | **Stock photos** on sign-in and as banners (6 images). The gate banner shows another organisation's name and crest. | `public/hero`, `public/banner` |
| F2 | **Tap targets** under 44 px: 24 on invitations, 21 on the gate, 4 on reports. | measured |
| F3 | **Demo passwords are in the production bundle.** | built and searched |
| F4 | Fonts are loaded from Google at run time. | `index.html` |
| F5 | No front-end or browser tests. | |

Passes: no axe violations (WCAG 2.2 AA, light and dark), no console errors, no sideways scrolling at 1440, 768 or 390 px.

## 3. Open questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Walk-ins (C1)? | Security registers one for a named host and checks them in at once; the host sees it marked as a walk-in |
| Q2 | Forgotten check-outs (C2)? | Visitors inside from an earlier day are flagged at the top of the gate; security closes them with a note. Nothing closes by itself |
| Q3 | Refusing entry (C3)? | Security can refuse an expected visitor with a reason; the host sees it |
| Q4 | Wrong check-in (C3)? | Security can undo it within 10 minutes |
| Q5 | History (C4)? | Every change recorded with who and when; the host sees it on a visit page |
| Q6 | Arrival notice (C5)? | Shown to the host inside the app (a banner and a count); no email or SMS |
| Q7 | Identification (C6)? | Optional ID type and the last 4 characters only, never the full number |
| Q8 | How far ahead (C7)? | 90 days |
| Q9 | Duplicate numbers (C8)? | Compare whole numbers, treating a 10-digit number as the same with or without +91 |
| Q10 | Photos (F1)? | Remove them |

## 4. Proposed plan

**Phase 1, backend.** Enums as text with the one-off upgrade; configured clock, `/api/health`, `X-Request-Id`; history; walk-ins; refuse and undo; overstay flag; ID note; the date limit and duplicate rule; paging, filtering and counts in SQL.

**Phase 2, front end.** New design without photos; self-hosted fonts; paged gate and invitations; a visit page with history; arrival notice; 44 px targets, no demo passwords in production; unit and Playwright tests.

**Phase 3.** README, completion report, screenshots, secret scan, local commit (no push).

**Risks.** Q8 refuses dates that are accepted today. A new REFUSED status changes the reports. The enum conversion can only be tested on H2.

Waiting for your go-ahead (answers to Q1 to Q10, or "use the proposed defaults") before changing any file.
