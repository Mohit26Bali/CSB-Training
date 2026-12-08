# Scholarship Applications: audit (Stages 1 to 4)

Read-only. No project file was changed. The backend ran on a throwaway in-memory database with the real database variables removed; both servers are stopped. The screenshots in `evidence/` were taken after my probes, so the "Sports Achievers Bursary" amount and a few criteria were edited by me to test the rules; the seed data starts with different values.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot 4.1.1, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `STUDENT`, `SCHOLARSHIP_ADMIN` |
| Entities | `User`, `ScholarshipProgram` (amount, deadline, minimum CGPA, income ceiling, active), `Application` (SUBMITTED, APPROVED, REJECTED) |
| Flow | a student applies with CGPA, family income, course, year and a statement; an eligibility score (0 to 100) and "meets criteria" are worked out; the admin approves or rejects with a reason; the student sees the decision |
| Seed | 2 admins, 14 students, 7 scholarships, 39 applications (22 waiting, 5 approved, 12 rejected) |
| Tests | 28 backend tests (16 service, 8 security, 3 settings, 1 context). No front-end or browser tests. |
| Already good | Safety pass (no default credentials), a unique (student, scholarship) constraint settling double clicks, a row lock when deciding (parallel-thread tests), per-user login lockout, field errors, a clear and tested scoring formula |

## 2. Audit findings

### Correctness (the ones that give wrong or unfair answers)

| # | Finding | Evidence |
|---|---|---|
| C1 | **Editing a scholarship's amount rewrites history.** "Total awarded" is today's amount multiplied by the number approved, because the award is not stored on the application. Tripling one scholarship's amount took its awarded total from 90,000 to 270,000, although the three approved students had each been told 30,000. | probe: `awarded before/after tripling the amount: 90000.0 270000.0` |
| C2 | **A scholarship's criteria can be changed after people applied.** Raising the minimum CGPA to 9.9 and the income ceiling to 1,000 changed nothing on a 9.0 CGPA applicant who had been marked "meets criteria" and scored 66: the score and the flag are frozen at submission. That is defensible (they applied under the old rules) but nothing says so, and the admin can change the rules halfway through a round with no trace. | probe: `after raising the bar to 9.9 / 1000: meets True score 66` |
| C3 | **There is no limit on the number of awards.** A scholarship has an amount but not a number of places or a budget, so every application can be approved, however many. | `ScholarshipProgram` has no such field |
| C4 | **An application that does not meet the criteria is approved with no warning.** One was approved with a single click and a one-word reason. | probe: `approve not meeting criteria` 200 |
| C5 | **A student can neither withdraw nor correct an application.** There is no endpoint for either (404), and the unique constraint stops them applying again, so a typo in the income or the statement is permanent. | probe: `student withdraws`, `student edits` 404 |
| C6 | **A scholarship can be created with a deadline in the past** ("Old", 2020): it is born closed. | probe: `past deadline program` 201 |
| C7 | Times and "today" come from the machine's clock with no configured time zone (`LocalDate.now()`, `LocalDateTime.now()`). The deadline day itself counts as open, in the server's zone. | `ApplicationService`, `ProgramService`, entities |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: `/admin/applications`, `/admin/programs`, `/applications/my` return everything; `page` and `size` are ignored (`size=2` returned all 39). The admin applications page is 5,025 px tall on a desktop and **20,319 px on a phone**. |
| S2 | The search and the scholarship and status filters on the admin list are done in memory after loading every application; the statistics and the programme list load every application too, and group them in Java. |
| S3 | The review list cannot be sorted by score or oldest first (only newest first), so the strongest candidates are not easy to find. |

### Operations

No `/api/health` (401), no `X-Request-Id`, no configured clock.

### Security checks (all passed)

Wrong role 403, no token 401, a CGPA above 10 refused, a negative income refused, a duplicate application refused (409), a closed scholarship refused, a decided application refused (409), a reason required for each decision. No secrets in the repository after the safety pass.

## 3. Front end

Measured in Microsoft Edge at 1440, 768 and 390 px, plus dark mode at 1440.

| Check | Result |
|---|---|
| Sideways scroll | none at any size |
| Axe (WCAG 2.2 AA) | **colour-contrast failures on the student's Scholarships page (11, light and dark)**; everything else clean |
| Touch targets under 44 px | every page: 4 to 53 per page (53 on the admin applications page) |
| Console errors | none |

Design problems seen:

1. **A stock-photo banner on every page** (a hand signing a form) pushes the work down 190 px.
2. **The admin review page is a long scroll of large cards**: one decision at a time, no sort, no way to compare, and no sign of how many scholarship places are left.
3. **The score and "meets criteria" are small badges**; the reasons behind them (CGPA against the minimum, income against the ceiling) are not shown side by side.
4. **The student's page does not say what happened to what they applied for** at a glance, and cannot withdraw.
5. Fonts load from a web service; **no unit tests or browser tests**.

## 4. Recommendations

### Phase 0 and 1: backend (the same pattern as the other projects)

1. **Award amount recorded at approval** (`awardedAmount` on the application); statistics add up the recorded amounts, so editing a scholarship's amount later does not change what was promised. Existing approved rows are filled from the scholarship's current amount on first start. (C1, Q1)
2. **Criteria locked once applications exist**: the minimum CGPA and the income ceiling cannot be changed after the first application (a clear field error); the name, description, amount, deadline and open/hidden switch can. The application keeps the criteria it was scored under. (C2, Q1)
3. **Optional number of awards** per scholarship (`awards`, empty means no limit). The admin sees "2 of 3 awards given"; approving beyond it is refused (`409`) with a message. Existing scholarships keep no limit. (C3, Q2)
4. **Approving below the criteria** is allowed, but the response says so (`belowCriteria`), the screen asks the admin to confirm, and it is recorded on the application. (C4, Q3)
5. **Withdraw**: `POST /api/applications/{id}/withdraw` (optional reason) while the application is waiting; the student can **apply again** while the scholarship is open (the same row is reused, back to waiting with the new details). History keeps who and when. (C5, Q4)
6. **A new scholarship's deadline must not be in the past** (a field error); editing is unchanged. (C6)
7. `app.timezone` clock for "today", deadlines and times; `GET /api/health`; `X-Request-Id`. (C7)
8. Optional `page`/`size` on every list, in SQL; `search` over name, username, course in SQL; **`sort=newest|oldest|score`** on the admin list; statistics from grouped SQL rather than loading every row. (S1 to S3)
9. Tests for each rule, including parallel ones (two admins approving the last award, withdrawing while an admin decides).

### Phase 2: front end

Hand-built system with the same kit as the finished projects, in an ink-teal and gold palette, self-hosted fonts, light and dark, contrast checked, no stock photos.

- **Student: Scholarships** as a list of what is open, closing soon and closed, each with the amount, deadline, the criteria in plain words, your own application state, and the apply dialog with the live score preview; **My applications** with a clear status line, the decision and the reason, withdraw, and re-apply.
- **Admin: Review** as a table on desktop and cards on a phone, with sort (newest, oldest, highest score), filters, search, paging, and a side panel with the application next to the criteria (CGPA against the minimum, income against the ceiling, in words); the decision dialog asks for a reason, confirms below-criteria approvals, and shows the awards left.
- **Admin: Scholarships** with awards given and left, applications, and the locked criteria explained; **Statistics** from recorded amounts.
- 44 px targets, visible focus, no sideways scroll at 390, 768, 1024, 1440; Vitest unit tests; Playwright end-to-end tests with axe in both themes.

### Phase 3 and 4 (not proposed to be built unless you ask)

Document upload and verification of income or marks, interviews, ranking across scholarships, renewals, instalments, notifications, a second reviewer. They need business rules the use case does not give.

## 5. Questions that change what I build

| # | Question | My default |
|---|---|---|
| Q1 | A scholarship's amount or criteria are edited after students applied? | **Amount may change; each approval records the amount at that moment. The minimum CGPA and income ceiling are locked after the first application.** |
| Q2 | A limit on the number of awards? | **Yes, optional per scholarship; approving beyond it is refused.** Existing ones have no limit. |
| Q3 | Approving an application that does not meet the criteria? | **Allowed, with an explicit confirmation, and recorded.** (Alternative: refuse.) |
| Q4 | May a student withdraw, and apply again? | **Yes: withdraw while waiting, and re-apply while the scholarship is open. No editing in place.** |
| Q5 | New scholarships with a deadline already past? | **Refuse** on create. |
| Q6 | Review tools: sort by score, and reject several at once with one reason (never approve several at once)? | **Yes to both.** |

## 6. What I will not change

Existing URLs and fields stay; new fields are added, not renamed. The scoring formula (60 for academics, 40 for need), the criteria rule, the unique (student, scholarship) constraint, the row lock, the rules that a decided application cannot be decided again and that every decision needs a reason, and "students see only their own applications" stay. No feature is removed. The demo accounts and seed data stay.

Nothing will be built until you approve. Say "approve" with your answers to Q1 to Q6 (or "yes to all"), or tell me what to change.
