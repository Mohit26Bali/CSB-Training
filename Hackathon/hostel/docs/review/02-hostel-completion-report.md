# Hostel Room Allocation: completion report

Follows `01-hostel-audit.md`. You approved it with "yes to all four" (Q1 to Q4). Phases 0, 1 and 2 are built and tested. Phases 3 and 4 were not proposed to be built (see the end).

## What changed

### Backend (commit `042ad5b`)

| Audit item | Result |
|---|---|
| C1 occupancy over 100% | The dashboard counts open rooms only. Residents who still live in a closed room are reported as `residentsInClosedRooms`. Occupancy cannot pass 100%. |
| C2 an edit without `active` reopened a room | A missing `active` keeps the room as it is. |
| C3 / Q1 closing or re-typing an occupied room | Refused with a field error naming the residents ("Student 1 and Student 2 live here, so the room cannot be closed"). Capacity and other edits still work. |
| C4 / Q2 wrong-type approval | Allowed. The response carries `roomType` and `typeDiffers`; the screen asks the warden to confirm; the student is told. |
| C5 / Q3 queue jumping | Allowed. The response carries `skippedAhead` (how many earlier requests were passed); the screen asks for confirmation and the Approved list shows it. |
| C6, C7 who and why | Vacating records `vacatedBy` and `vacateReason`; cancelling records who and an optional reason. |
| Q4 move a resident | `PUT /api/admin/allocations/{id}/move`. One step: old stay ended (who, why), new stay begun (`movedFrom`). Both rooms are locked lowest id first, so two moves cannot deadlock; a move that cannot happen changes nothing. |
| C8 / O3 clock | `app.timezone` (default `Asia/Kolkata`); all request, decision and move times use it, cut to microseconds so what is stored equals what is compared. |
| S1 to S5 paging and search | Optional `page`/`size` and `search` on every list, in SQL. Waiting-list places come from one ids-only query. Without `page` every list still returns everything. |
| O1, O2 | `GET /api/health`; `X-Request-Id` on every response and every log line. |
| O4 | `POST /api/requests/{id}/cancel` with an optional reason. `DELETE` stays. |

Existing URLs and fields are unchanged; everything new is an addition. Two behaviours differ for existing callers, both intended: the requests list now shows decided requests newest first after the waiting list (they were oldest first), and the dashboard's `byType` counts open rooms only (it counted closed ones).

Old tests: one changed. `roomCapacityCannotDropBelowItsOccupants` raised a room's capacity and also changed its type while students lived there; type changes are now refused, so it keeps the type.

### Front end (Phase 2)

Rebuilt by hand with the same design system as the other finished projects, in a steel-blue palette with self-hosted fonts, light and dark. No stock photos remain (the banners, login photos and room pictures were removed).

- **Board** (warden home): occupancy, beds free, waiting (with the oldest wait), closed rooms; floors as rows, rooms as tiles with one square per bed; a room opens to its residents with Move, Left and Edit.
- **Requests**: the waiting list with place and wait time, search, status tabs, paging, select several and reject with one reason; an allocate dialog that lists the preferred type first and asks for confirmation on a different type or a skipped line.
- **Residents**: search, move, mark as left with a reason, full history with who and why.
- **Rooms**: filters by type and state, search, edit panel that explains what is locked and why.
- **Student**: one status panel (room, or place in line and wait), request history with the warden's reason, cancel with an optional reason, free rooms with bed squares.
- Sign-in and register rebuilt; demo logins only in a development build (checked: not in the production bundle).

## Evidence

| Check | Result |
|---|---|
| Backend tests | **56 pass** (28 before; 28 new: closed rooms and dashboard, locked type and open state, skipped line, type flag, moves incl. parallel and cross moves, paging, search with `%`, who and why, new endpoints through the security chain, health and request id) |
| Front-end unit tests | **12 pass** (display helpers) |
| Browser tests (Edge, own backend on H2) | **45 pass**: every flow for both roles; axe WCAG 2.2 AA in light and dark on every page and dialog; layout at 390, 768, 1024, 1440 px with no sideways scroll and 44 px targets; keyboard: focus trap, Escape, skip link, phone menu |
| Postman CLI | **90 requests, 141 assertions, 0 failed.** The original 55 requests still pass unchanged, which shows the existing API contract is intact; 35 new requests cover the new behaviour |
| Build, type-check, lint | clean (one existing lint warning in the route guard) |
| Console errors during screenshots | none |
| Secret scan | no credentials in the changes; production bundle has no demo passwords |

Screenshots are in `evidence/after-*.png` next to the original `current-*.png`.

Problems found and fixed on the way: a real bug in my own new code (a request counted itself as ahead of itself because Java time has more precision than the database; fixed by cutting times to microseconds); an "Open the requests" link under 44 px; a filter row that scrolled sideways at 390 px; a radio-button measurement in the test helper; several test locators.

## Known limitations (recorded, not built)

- Phase 3: gender or course rules, fees and deposits, move-in and move-out dates, roommate preferences, maintenance tickets, notifications, importing students. They need business rules the use case does not give (Q5 and Q6 were left as they are).
- A student cannot ask to move, and a rejected student can ask again straight away.
- Lists do not know their total, so they have Previous and Next instead of page numbers.
- New columns are added by Hibernate. **Please check on your own MySQL** after the first start: `room_requests.skipped_ahead`, `room_allocations.vacated_by`, `vacate_reason`, `moved_from`.
- Login throttling is in memory; the token is kept in `sessionStorage`.

## For you to do

- Push the new commits (I do not push).
- Rotate the MySQL root password if you have not; the old default is still in the public repository's history.
