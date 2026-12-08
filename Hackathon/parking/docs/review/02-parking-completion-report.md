# Parking Slot Management: completion report

Follows `01-parking-audit.md`. You approved it with "yes to all seven" (Q1 to Q7). Phases 0, 1 and 2 are built and tested. Phases 3 and 4 were not proposed to be built (see the end).

## What changed

### Backend (commit `ff83802`)

| Audit item | Result |
|---|---|
| C1 / Q1 a slot in use could be moved or renamed | While someone is parked in a slot its code, floor and status are locked, with a field error naming the employee. Other edits still work, and leaving `status` out keeps the status. |
| C2 / Q7 one vehicle on two pending requests | Refused when the request is sent ("already on another employee's pending request"). Two requests sent in the same instant can both get in; the second then fails at approval, so a car can never be given two slots. |
| C3 / Q3 preferred floor | Must be a floor that has slots (field error listing the floors). Giving a slot on another floor is allowed; the response says `floorDiffers` and `slotFloor`, the screen asks for confirmation, and the employee is told. |
| C4 / Q2 reserved bays | Allowed only with `allowReserved: true` (the screen asks the admin to confirm); without it the old refusal stays. A bay under maintenance can never be given. A held reserved bay counts as usable, so the dashboard cannot pass 100%. |
| C5 / Q4 the queue | Approving ahead is allowed and counted (`skippedAhead`), recorded, and confirmed on screen. |
| C6 who and why | Release records `releasedBy` and `releaseReason`; cancelling records who and an optional reason. |
| C8 / Q5 history | `GET /api/parking/allocations/my`, newest first, paged. |
| Q6 move | `PUT /api/admin/allocations/{id}/move`: one step, both slots locked lowest id first, old allocation kept with who and why, new one has `movedFrom`; a move that cannot happen changes nothing. |
| C7 clock | `app.timezone` (default `Asia/Kolkata`); times are cut to microseconds so what is stored equals what is compared (the same fix that Hostel needed). |
| S1 to S4 paging and search | Optional `page`/`size`/`search` on every list, in SQL: slots (floor, status, code), requests (employee, vehicle, slot), allocations (employee, vehicle, slot, one slot), the employee's own lists, and the free slots. Queue places come from one ids-only query. Without `page` every list still returns everything. |
| Operations | `GET /api/health`; `X-Request-Id` on every response and log line; `POST /api/parking/requests/{id}/cancel` with an optional reason (`DELETE` stays). |

Existing URLs and fields are unchanged; everything new is an addition. Two behaviours differ for existing callers, both intended: the requests list now shows decided requests newest first after the queue (they were oldest first), and the dashboard counts held reserved bays as usable.

Old tests: one changed. `anOccupiedSlotCannotBeMarkedReservedOrMaintenance` renamed a slot while someone was parked in it; renaming is now refused, so it keeps the code.

### Front end (Phase 2)

Rebuilt by hand with the same design system as the other finished projects, in a graphite and amber palette with self-hosted fonts, light and dark. The stock photos (banners, login photos) are gone, and the map's colours now pass contrast because every bay says its state in words and the colour is only a helper.

- **Lot**: occupancy, free slots, waiting (with the oldest wait), reserved and closed; floors as rows, bays as tiles (code, state word, vehicle); filter by state; a bay opens to who is parked there with Move, Release and Edit.
- **Requests**: the queue with place and wait time, search by employee, vehicle or slot, status tabs, paging, select several and reject with one reason; an allocate dialog that lists the preferred floor first, reserved bays last under their own heading, and asks for confirmation on another floor, a reserved bay or a skipped line.
- **Allocations**: search, move, release with a reason, full history with who and why.
- **Slots**: filters by floor and status, search, add and edit; the form explains what is locked and why.
- **Employee**: one status panel (slot, vehicle and floor, or place in the queue and wait), request history with the admin's reason, cancel with an optional reason, "Slots I have had", free slots by floor.
- Sign-in and register rebuilt; demo logins only in a development build (checked: not in the production bundle).

## Evidence

| Check | Result |
|---|---|
| Backend tests | **58 pass** (27 before; 31 new: locked slots, vehicle on one request, preferred floor, floor flag, reserved bays and the dashboard, queue, moves incl. parallel and cross moves, paging, search with `%`, who and why, history, new endpoints through the security chain, health and request id) |
| Front-end unit tests | **9 pass** (display helpers) |
| Browser tests (Edge, own backend on H2) | **45 pass**: every flow for both roles; axe WCAG 2.2 AA in light and dark on every page and dialog; layout at 390, 768, 1024, 1440 px with no sideways scroll and 44 px targets; keyboard: focus trap, Escape, skip link, phone menu |
| Postman CLI | **96 requests, 152 assertions, 0 failed**, run twice in a row on the same server. The original 54 requests pass unchanged, which shows the existing API contract is intact; 42 new requests cover the new behaviour |
| Build, type-check, lint | clean (one existing lint warning in the route guard) |
| Console errors during screenshots | none |
| Secret scan | no credentials in the changes; the production bundle has no demo passwords |

Screenshots are in `evidence/after-*.png` next to the original `current-*.png`.

Problems found and fixed on the way: a Postman variable name that lower-casing had broken, a floor number the older requests had already created, and one e2e assertion that depended on floors other tests had added.

## Known limitations (recorded, not built)

- Phase 3: time-limited or shared slots, visitor passes, EV or accessible bays with eligibility, fees, plate recognition, notifications, importing employees. They need business rules the use case does not give.
- An employee cannot ask to move, and a rejected employee can ask again straight away.
- A vehicle on two requests sent in the same instant is caught at approval, not at request time (see Q7 above).
- Lists do not know their total, so they have Previous and Next instead of page numbers.
- New columns are added by Hibernate. **Please check on your own MySQL** after the first start: `parking_requests.skipped_ahead`, `parking_allocations.release_reason` and `moved_from`.
- Login throttling is in memory; the token is kept in `sessionStorage`.

## For you to do

- Push the new commits (I do not push).
- Rotate the MySQL root password if you have not; the old default is still in the public repository's history.
