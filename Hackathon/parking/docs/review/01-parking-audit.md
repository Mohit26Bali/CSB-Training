# Parking Slot Management: audit (Stages 1 to 4)

Read-only. No project file was changed. The backend ran on a throwaway in-memory database with the real database variables removed; both servers are stopped. The screenshots in `evidence/` were taken after my probes, so slot F0-03 shows under Floor 1 (I moved it to test the rules); the seed data starts with it on the ground floor.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot 4.1.1, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `PARKING_ADMIN` |
| Entities | `User`, `ParkingSlot` (AVAILABLE, RESERVED, MAINTENANCE), `ParkingRequest`, `ParkingAllocation` |
| Flow | employee sends a request with a vehicle number, it joins the queue, the admin allocates a slot (or rejects with a reason), the admin releases it when the allocation ends |
| Seed | 2 admins, 30 employees, 32 slots on 4 floors (2 reserved, 2 under maintenance), 29 requests |
| Tests | 27 backend tests (18 service, 5 security, 3 settings, 1 context). No front-end or browser tests. |
| Already good | Safety pass (no default credentials), row-lock concurrency tested with parallel threads, per-user login lockout, vehicle numbers tidied and checked, field errors, employees never see who holds a slot |

## 2. Audit findings

This project has the same shape as Hostel, so many findings repeat; the new ones are in bold.

### Correctness

| # | Finding | Evidence |
|---|---|---|
| C1 | **A slot that is in use can be moved to another floor or renamed.** The admin changed F0-03, where an employee is parked, to floor 1: the call succeeded, the map and the employee's page now say floor 1, and the car has not moved. Status changes are protected while a slot is held; floor and code are not. | probe: `move occupied slot to other floor` 200 |
| C2 | **Two employees can both have a pending request for the same vehicle.** Both were accepted (201, 201). The admin approves the first; the second then fails at approval with "Vehicle … is already parked in another slot" and is stuck in the queue until someone rejects it by hand. | probe: `two pending, same vehicle: 201 201`, then `409` |
| C3 | **The preferred floor is never used or checked.** A request for floor 9 (no such floor) was accepted; approving into any other floor raised no notice for the admin and none for the employee. | probe: `floor 9 pref` 201, approve on floor 0 -> 200 |
| C4 | **A reserved bay can never be allocated.** "Reserved" slots (visitor and CEO bays) are refused for everyone, so a reserved bay cannot be given to the person it is reserved for. (Business question Q2.) | probe: `approve into RESERVED` 400 |
| C5 | The queue is not enforced: the admin can approve any request ahead of earlier ones, and nothing records or says that the line was skipped; employees are told "you are number 4 in the queue". | code: `approve` has no order check |
| C6 | **Release, cancel and reject keep no reason for ending a stay or cancelling.** `releasedBy` exists, but nothing says why a slot was released; a cancelled request keeps no author. | `ParkingAllocation.release`, `ParkingRequest.cancel` |
| C7 | Times come from the machine's clock, no configured time zone (`LocalDateTime.now()` in the entities and seeder). | entities |
| C8 | **An employee cannot see their past allocations.** Only the current slot exists in the API for them; there is no history (when they held F2-03, which vehicle). | probe: `/parking/allocation/history` 404 |
| C9 | Dashboard maths is correct (occupancy counts usable slots only, 82% = 23 of 28); reserved and closed slots are shown separately. No fault found here. | probe: `dash` |

### Scale and performance

| # | Finding |
|---|---|
| S1 | Nothing is paged: `/admin/requests`, `/admin/slots`, `/admin/allocations`, `/parking/requests/my` return everything; `page` and `size` are ignored (`size=2` returned all 29). |
| S2 | Every request list loads every request to work out the queue place (`indexOf` inside a stream); the dashboard loads them all to count the pending ones. |
| S3 | Status filtering, floor filtering and the "free slots" list are done in memory after loading everything. |
| S4 | No search by employee, vehicle or slot (the allocations page is 2,837 px tall). |

### Operations

No `/api/health` (401), no `X-Request-Id`, no configured clock. `DELETE` is the only cancel; it cannot carry a reason.

### Security checks (all passed)

Wrong role 403, no token 401, bad vehicle numbers 400 with a message (`ABCDEF`, `1234567`, symbols, too long), duplicate or odd slot codes 400, floor above 9 400, closing an occupied slot 400, a request already decided 409. No secrets in the repository after the safety pass.

## 3. Front end

Measured in Microsoft Edge at 1440, 768 and 390 px, plus dark mode at 1440.

| Check | Result |
|---|---|
| Sideways scroll | none at any size |
| Axe (WCAG 2.2 AA) | **colour-contrast failures on every page in light mode** (1 per page, **31 on the slot map**) and in dark mode (up to 15 on the slot map) |
| Touch targets under 44 px | every page: 4 to 29 per page |
| Console errors | none |

Design problems seen:

1. **A stock-photo banner on every page** (cracked concrete, a barrier arm). It pushes the work down 190 px and says nothing.
2. **The slot map is the right idea but its colours fail contrast** (small coloured text on pale tints: "In use", "Free", "Reserved"), and it relies on colour plus a tiny label. 31 failures on one page.
3. **Requests are large cards**, four to a screen, with no search and no bulk action.
4. **No floor view for the admin that works from the request**: allocating means choosing from a list, not from the map the admin already knows.
5. **Allocations is a 2,837 px list** with no search; the employee cannot find who holds which slot or which vehicle.
6. **Generic teal and system look**; fonts load from a web service.
7. **No unit tests or browser tests** for any page.

## 4. Recommendations

### Phase 0 and 1: backend (the same pattern as Hostel)

1. A slot with someone parked in it cannot change floor or code (same rule as status); other edits stay. (C1, Q1)
2. A second pending request for a vehicle that already has one, from another employee, is refused at request time with a clear message; a vehicle already parked is still refused. (C2)
3. A preferred floor must be a floor that has slots; when the admin allocates a slot on a different floor, the response says so (`floorDiffers`) and the screen asks to confirm. (C3, Q3)
4. Reserved bays: **allow the admin to allocate a reserved bay** with an explicit confirmation ("This bay is reserved"), recorded on the allocation. Other statuses (maintenance) stay refused. (C4, Q2)
5. Approving ahead of the line is allowed, counted (`skippedAhead`), recorded and confirmed on screen. (C5, Q4)
6. Release and cancel record who and an optional reason. (C6)
7. A new `GET /api/parking/allocations/my` returns the employee's history; the current-slot endpoint stays. (C8, Q5)
8. Move an allocated employee to another slot in one step (`PUT /api/admin/allocations/{id}/move`), keeping history and never leaving them without a slot. (Q6)
9. Optional `page`/`size`/`search` on every list in SQL; floor filter in SQL; queue places from ids only. (S1 to S4)
10. `GET /api/health`, `X-Request-Id`, an `app.timezone` clock, `POST /requests/{id}/cancel` with an optional reason (`DELETE` stays). (C7, operations)
11. Tests for each rule, including parallel ones for two requests with one vehicle and two moves into one slot.

### Phase 2: front end

Hand-built system (not a landing-page template) with the same kit as the finished projects, a graphite and signal-amber palette, self-hosted fonts, light and dark, contrast checked, no stock photos.

- **Lot map** as the admin's home: floors as rows, bays as tiles with the slot code, a word and a shape for each state (free, in use with the plate, reserved, closed), contrast-safe; click a bay for its occupant, release, move, or edit; the numbers (occupancy, free, waiting with the oldest wait) on top.
- **Requests**: dense list with the place in line and wait time, search by name or vehicle, paging, tick several and reject with one reason; the allocate dialog is a picker by floor that puts the preferred floor first and asks for confirmation on a different floor, a reserved bay or a skipped line.
- **Allocations**: searchable by employee, vehicle or slot, current or history, with who and why.
- **Employee**: one status panel (slot and vehicle, or place in the queue), request and parking history, free slots by floor with a plain map.
- 44 px targets, visible focus, no sideways scroll at 390, 768, 1024, 1440; Vitest unit tests; Playwright end-to-end tests with axe in both themes.

### Phase 3 and 4 (not proposed to be built unless you ask)

Visitor passes, time-limited or shared slots, EV or accessible bays with eligibility, fees, number-plate recognition, notifications, bulk import of employees. They need business rules the use case does not give.

## 5. Questions that change what I build

| # | Question | My default |
|---|---|---|
| Q1 | May the admin change the floor or code of a slot while someone is parked in it? | **No**: refuse and name the employee (release or move them first). |
| Q2 | Reserved bays: may the admin allocate one? | **Yes, with an explicit confirmation**, recorded. Closed (maintenance) bays stay refused. |
| Q3 | If the slot is on a different floor than the employee asked for? | **Allow, but make the admin confirm**, and tell the employee. |
| Q4 | If the admin approves ahead of the queue? | **Allow, count how many were passed, record it, and confirm on screen.** |
| Q5 | Give employees a history of their past slots? | **Yes** (read-only). |
| Q6 | Add "move to another slot" for admins? | **Yes**, keeping history. |
| Q7 | A second pending request for a vehicle that already has one? | **Refuse at request time** with a clear message. |

## 6. What I will not change

Existing URLs and fields stay; new fields are added, not renamed. `DELETE /parking/requests/{id}` stays. Slot codes, floors 0 to 9, one slot per employee, one pending request per employee, the vehicle-number rules, row locking and "employees never see who holds a slot" stay. No feature is removed. The demo accounts and seed data stay. Ordering note: as in Hostel, decided requests will come after the queue, newest first.

Nothing will be built until you approve. Say "approve" with your answers to Q1 to Q7 (or "yes to all"), or tell me what to change.
