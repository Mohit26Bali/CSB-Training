# Scholarship Applications: completion report

Follows `01-scholarship-audit.md`. You approved it with "yes to all six" (Q1 to Q6). Phases 0, 1 and 2 are built and tested. Phases 3 and 4 were not proposed to be built (see the end).

## What changed

### Backend (commit `0025705`)

| Audit item | Result |
|---|---|
| C1 / Q1 amount edits rewrote history | An approval records the amount promised at that moment (`awardedAmount`). Statistics add up the recorded amounts, so tripling a scholarship's amount no longer changes what was awarded (tested: 50,000 stays 50,000 and the next approval records 150,000). Approvals from before this change get the scholarship's current amount once, on the first start. |
| C2 / Q1 criteria changed under applicants | The minimum CGPA and the income ceiling are locked once anyone has applied (a field error says how many applications were scored under them). The amount, deadline, description, number of awards and the open switch can still change. An application keeps the score it was given. |
| C3 / Q2 no limit on awards | Optional `awards` per scholarship (empty means no limit). Approving beyond it is refused with a `409`; rejecting is always possible; the number cannot go below the awards given. Applying and deciding lock the scholarship's row, so two administrators approving the last award at once give it once (tested with parallel threads). |
| C4 / Q3 approving below the criteria | Allowed. The response carries `belowCriteria`, the screen asks for a confirmation, and the review list says so afterwards. |
| C5 / Q4 withdraw and apply again | `POST /api/applications/{id}/withdraw` while waiting, with an optional reason. Applying again while the scholarship is open reuses the same application with the new details; the history of having withdrawn is kept (`withdrawals`). A decided application cannot be withdrawn; another student or an administrator cannot withdraw it. |
| C6 / Q5 past deadline | A new scholarship with a deadline in the past is refused (a field error). Today is fine. Editing is unchanged. |
| C7 clock | `app.timezone` (default `Asia/Kolkata`) for "today", deadlines and all times; times are cut to microseconds. |
| S1 to S3 paging, search, sorting | Optional `page`/`size`/`search` on the admin list and the student's own list, in SQL; `search` also matches the scholarship's name; **`sort=newest|oldest|score`** (ties go to the earlier application). The statistics and the scholarship lists come from grouped SQL instead of loading every application. |
| Operations | `GET /api/health`; `X-Request-Id` on every response and log line. `GET /api/programs` also carries the awards left and, for a student, their own application status. |
| Q6 | Sorting by score and rejecting several at once are in; there is no way to approve several at once. |

Existing URLs and fields are unchanged; everything new is an addition. Behaviour that differs for existing callers, as intended: `total` in the statistics counts live applications (withdrawn ones are counted apart), and an application list now includes `WITHDRAWN` entries.

No existing test needed changing.

### Front end (Phase 2)

Rebuilt by hand with the same design system as the other finished projects, in an ink-teal palette with self-hosted fonts, light and dark. The stock photos are gone, and the contrast failures on the student's scholarships page with them.

- **Student: Scholarships** as "Open for applications" and "Closed": amount, the deadline in words, the criteria in plain words, the awards left, your own application state; the apply dialog with a live score preview and a clear "does not meet the criteria, you can still apply" note. **My applications** with the decision, the reason, the amount awarded, withdraw with a reason, and apply again.
- **Admin: Overview** (waiting with the oldest wait, approved, rejected, awarded so far, each scholarship's awards with a link to its waiting applications). **Review** with status tabs, search, a scholarship filter, sort by score, paging; each application beside the criteria in words (CGPA against the minimum, income against the ceiling); approve one at a time (confirmation below the criteria, blocked when no award is left); reject several with one reason. **Scholarships** with awards, applications and the locked criteria explained in the form.
- A bug in the old apply form is fixed: leaving the CGPA or income blank sent zero instead of saying it is required.
- Sign-in and register rebuilt; demo logins only in a development build (checked: not in the production bundle).

## Evidence

| Check | Result |
|---|---|
| Backend tests | **51 pass** (28 before; 23 new: recorded awards, locked criteria, award limits and the parallel last award, below-criteria approvals, withdraw and apply again, deadlines, sorting, paging, search with `%`, statistics, new endpoints through the security chain, health and request id) |
| Front-end unit tests | **12 pass** (display helpers, deadline words, awards text, the score preview) |
| Browser tests (Edge, own backend on H2) | **42 pass**: every flow for both roles; axe WCAG 2.2 AA in light and dark on every page and dialog; layout at 390, 768, 1024, 1440 px with no sideways scroll and 44 px targets; keyboard: focus trap, Escape, skip link, phone menu |
| Postman CLI | **76 requests, 126 assertions, 0 failed**, run twice in a row on the same server. Two of the old steps had to change, on purpose: one created a scholarship with a past deadline (now refused) and one re-sent different criteria after applications existed (now locked). The other 40 original requests pass unchanged; 34 new requests cover the new behaviour |
| Build, type-check, lint | clean (one existing lint warning in the route guard) |
| Console errors during screenshots | none |
| Secret scan | no credentials in the changes; the production bundle has no demo passwords |

Screenshots are in `evidence/after-*.png` next to the original `current-*.png`.

Problems found and fixed on the way: blank CGPA and income sent as zero (above); an accidentally truncated file while editing (restored from git before anything else changed); tests whose expectations did not match the score formula or the tie rule; a locator that matched two labels.

## Known limitations (recorded, not built)

- No in-place editing: a student withdraws and applies again (while the scholarship is open).
- No document upload or verification, interviews, ranking across scholarships, renewals, instalments, notifications or second reviewer; they need business rules the use case does not give.
- The score is a simple formula. An application keeps the score and flag it was given at submission, which is why the criteria are locked once students apply.
- Lists do not know their total, so they have Previous and Next instead of page numbers.
- New columns are added by Hibernate. **Please check on your own MySQL** after the first start: `scholarship_programs.awards`, and `applications.awarded_amount`, `withdrawn_at`, `withdraw_reason`, `withdrawals`. The first start also fills `awarded_amount` for approvals made before.
- Login throttling is in memory; the token is kept in `sessionStorage`.

## For you to do

- Push the new commits (I do not push).
- Rotate the MySQL root password if you have not; the old default is still in the public repository's history.
