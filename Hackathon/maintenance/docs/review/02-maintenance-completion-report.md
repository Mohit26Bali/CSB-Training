# Community Maintenance Requests: completion report

Follows `01-maintenance-audit.md`. All six open questions were answered "use the proposed default", and all of Phase 1 (backend) and Phase 2 (front end) was built.

## Decisions taken (the six defaults)

| # | Decision |
|---|---|
| Q1 | Targets by priority: emergency 4 h, high 24 h, medium 3 days, low 7 days (`app.targets.*-hours`). A request is overdue once past its target. |
| Q2 | A technician of another trade can be assigned, after an explicit confirmation (the server answers 409 until `allowTradeMismatch` is sent). |
| Q3 | A resident can cancel while a request is open or assigned, add details, confirm a resolved request, or send it back within 7 days with a reason. Nothing closes automatically. |
| Q4 | A similar active request (same kind and place) is shown before reporting, and reports can be linked to an original by the manager. |
| Q5 | Technicians can be edited; there is no cap on jobs per technician. |
| Q6 | Manager notes can be internal; residents never receive them. |

## What changed

**Back end (commit `58906b7`)**: row locks taken in one order (technician, then request; duplicates lowest id first) close the deactivate-versus-assign race (23 of 25 races were inconsistent before; the 60-round parallel test now passes, and fails 60 of 60 if the lock is removed); a history table; priority-based targets and overdue; `CANCELLED` and a duplicate link; paging and filters in SQL; `/api/health`; `X-Request-Id` on every response and log line; a configurable time zone. 86 tests, all passing; the Postman collection grew from 53 to 102 requests (167 assertions) and runs clean twice.

**Front end (this commit)**: a new design (olive and brass, Bricolage Grotesque and Public Sans self-hosted, light and dark), no stock photos; queue tabs with live counts, search, filters, sort, paging, URL-driven links from the overview; a request drawer with the full history; assign, start, resolve, duplicate, cancel and reopen dialogs; technician add/edit/availability; an overview whose tiles link into the queue.

## Measured results

| | Before | After |
|---|---|---|
| Browser tests | none | 42 (Edge): resident and manager workflows, four screen sizes, axe WCAG 2.2 AA in light and dark, keyboard |
| Unit tests (front end) | none | 15 |
| axe violations | 5 nodes (Technicians page, contrast) | 0 on every page, dialog and drawer, both themes |
| Controls under 44 px | 4 to 53 per page | 0 (checked at 390, 768, 1024, 1440 px) |
| Manager queue on a phone | 6,515 px tall | 3,373 px (10 cards per page, filters folded away) |
| Demo passwords in the production bundle | present | absent (asserted by a test) |
| Photos from third parties | 7 | 0 |

Screenshots: `docs/review/evidence/after-*.png` (compare `current-*.png`).

## Found and fixed while testing

- A dialog with an autofocused field lost track of the control that opened it, so Escape did not hand focus back (the opener is now read before the field takes focus).
- The queue's request-number links were 24 px tall.
- Tab names read "Needs attention(20)" to a screen reader (a space was missing).
- At 1024 px the table overflowed by 27 px: the table now shows from 1280 px and cards below.

## Not verified / to do on your side

- **MySQL.** Hibernate maps a plain enum to a native `ENUM` column and `ddl-auto=update` never alters it, so adding `CANCELLED` would fail on an existing database. Every enum is now mapped as text and `SchemaUpgrade` converts old columns once at start. Only H2 was available, so **try it on a copy of your real database first**. The same applies to Scholarship (`WITHDRAWN`, commit `2c017a7`).
- Login throttling is in memory; the JWT is in `sessionStorage` (unchanged, listed in the README).
