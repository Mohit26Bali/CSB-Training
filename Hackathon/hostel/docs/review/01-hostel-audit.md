# Hostel Room Allocation: audit (Stages 1 to 4)

Read-only. No project file was changed. The backend ran on a throwaway in-memory database with the real database variables removed, and both servers are stopped. The screenshots in `evidence/` were taken after my probes, so room A-101 shows as a dormitory because I changed its type to test the rules; the seed data starts with A-101 as a single.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot 4.1.1, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `STUDENT`, `HOSTEL_ADMIN` (the warden) |
| Entities | `User`, `Room`, `RoomRequest`, `RoomAllocation` |
| Flow | student asks, request joins the waiting list, warden allocates a room or rejects with a reason, warden vacates when the student leaves |
| Seed | 2 wardens, 30 students, 24 rooms on 4 floors (one closed), 29 requests |
| Tests | 28 backend tests (19 service, 5 security, 3 settings, 1 context). No front-end tests, no browser tests. |
| Already good | Safety pass (no default credentials), row-lock concurrency on approve/cancel/vacate with parallel-thread tests, per-user login lockout, field-level errors, students never see who lives in a room |

## 2. Audit findings

### Correctness (the ones that give wrong answers)

| # | Finding | Evidence |
|---|---|---|
| C1 | **The dashboard can show more than 100% occupancy.** Beds are counted over open rooms only, but residents are counted over every room. Closing the rooms that have people in them gives 20 beds, 23 residents, **115%**, 0 beds free. | probe: all occupied rooms closed -> `occupancyPercent: 115` |
| C2 | **Editing a room without sending `active` silently reopens a closed room.** `PUT /admin/rooms/{id}` with the field missing turned maintenance room A-406 back on. Any client that forgets the field undoes maintenance. | probe: `PUT without active` -> `active: true` |
| C3 | **A warden can close or re-type a room that has people living in it, with no warning.** A single room with one resident became a dormitory. Closing it leaves residents in a room that students can no longer see and the dashboard no longer counts (see C1). | probe: `retype occupied` 200 |
| C4 | **A request can be approved into a room of the wrong type, silently.** The student asked for a single, was given a double, and nothing in the response or the screen says so. | probe: `approve mismatched type` 200 |
| C5 | **The waiting list is not enforced.** Request #4 was approved before #1, and nothing records or says that the line was skipped. Students are told "you are number 4 on the waiting list". | probe: `approve #4 before #1` 200 |
| C6 | **A vacated allocation records no reason and no one.** `vacatedAt` is set but there is no `vacatedBy`, so the history cannot say who ended a stay. | `RoomAllocation` has no such field |
| C7 | **Cancel keeps no author.** Cancelling a request stores only a time. Rejections keep the warden's name, cancellations keep nothing. | `RoomRequest.cancel()` |
| C8 | **Times come from the machine's clock, with no configured time zone** (`LocalDateTime.now()` in four entities and the seeder), so the queue order and "sent 2 Dec" change with the server's zone and tests cannot fix the time. | `RoomRequest`, `RoomAllocation` |

### Scale and performance

| # | Finding | Evidence |
|---|---|---|
| S1 | **Nothing is paged.** `/admin/requests`, `/admin/rooms`, `/admin/allocations` and `/requests/my` return everything. `page` and `size` are ignored (`size=2` returned all 29). | probe: `paging ignored: 29` |
| S2 | **Every request list loads every request to work out the queue place.** `queuePositions()` reads the whole table and uses `indexOf` inside a stream, which is quadratic. The dashboard does the same just to count pending requests. | `HostelService.queuePositions`, `dashboard` |
| S3 | **Status filtering happens in memory**, after loading all rows (`allRequests` filters a full list). | `HostelService.allRequests` |
| S4 | **The room list and "who lives where" are built from all active allocations on every call**, with no database filter by room type. | `RoomService.occupants` |
| S5 | **No search.** A warden cannot find a student's request or a resident by name; the pages are long scrolls (the rooms page is 2,720 px tall on a desktop, 7,369 px on a phone). | screenshots |

### Operations and consistency with the other projects

| # | Finding |
|---|---|
| O1 | No `/api/health` endpoint (the probe got 401). |
| O2 | No request id: responses carry no `X-Request-Id` and log lines have no id, so a user report cannot be matched to a log line. |
| O3 | No configured clock (`app.timezone`), see C8. |
| O4 | Student cancel is `DELETE /requests/{id}`, which cannot carry a reason or be retried safely by every client. (Kept for compatibility if we add `POST .../cancel`.) |
| O5 | No move/transfer between rooms. The message says "Ask the warden if you want to move" but the warden has no way to do it except vacate plus a new request, which sends the student to the back of the line. |

### Security checks (all passed)

Wrong role gets 403, no token gets 401, bad filters get 400 with a clear message, over-long notes and bad usernames get field errors, a missing room gets a field error, a second pending request gets 409. No secrets in the repository after the safety pass.

## 3. Front end

Measured in Microsoft Edge at 1440, 768 and 390 px, light mode, plus dark mode at 1440 px.

| Check | Result |
|---|---|
| Sideways scroll | none at any size |
| Axe (WCAG 2.2 AA) | no violations in light mode; **dark mode has colour-contrast failures** on My room (2) and Requests (4) |
| Touch targets under 44 px | every page: 1 to 36 per page (36 on the rooms page, 29 on residents) |
| Console errors | none |

Design problems seen in the screenshots:

1. **A stock-photo banner sits at the top of every staff page** ("Reception", a building, people on bunk beds). It pushes the work down 190 px, and the same bunk-bed photo is reused on several room cards, so the photo says nothing about the room. This is an operational tool, so the working surface should come first.
2. **Every request is a large card.** Four fit on a screen; a warden with 40 pending requests scrolls a long way, with no search and no way to act on several at once.
3. **The approve dialog is a plain list.** It sorts matching types first but does not say which rooms are the wrong type, which floors suit the student's note, or how many beds are left in each type.
4. **Residents** is a 2,754 px list with no search and no way to see all residents of one room or floor together.
5. **No room board.** The warden cannot see the whole building at a glance (floor by floor, each bed filled or empty), which is the question this app exists to answer.
6. **Colour palette is generic indigo**; contrast is weak in dark mode.
7. **Fonts load from a web service** (Manrope), not from the app.
8. **No unit tests or browser tests** for any page.

## 4. Recommendations

### Phase 0 and 1: backend (same pattern as the other projects)

1. Dashboard: count residents only in open rooms **and** list "residents in closed rooms" separately, so occupancy can never pass 100% and the warden still sees who is affected. (C1)
2. `PUT /admin/rooms/{id}`: a missing `active` keeps the room's current state. (C2)
3. Refuse to **close** a room, or **change its type**, while students live in it, with a message naming them; the warden vacates or moves them first. Capacity stays protected as now. (C3, needs your decision, Q1)
4. Approving into a room of a different type than the student asked for: allowed, but the response carries a `typeDiffers` note and the screen asks the warden to confirm. (C4, Q2)
5. Waiting list: approving out of order is allowed (a warden may have a good reason) but the response says how many earlier requests were passed, and the request records `skippedAhead`. (C5, Q3)
6. Record `vacatedBy` and an optional reason; record `cancelledBy` on cancellations. Additive fields. (C6, C7)
7. Move a resident to another room in one step (`PUT /admin/allocations/{id}/move`), keeping their history and never leaving them without a bed. (O5, Q4)
8. Optional `page`/`size` on the lists and a `search` filter, with SQL queries instead of loading everything; the queue position counts in SQL. Without `page` the lists still return everything, so existing clients keep working. (S1 to S5)
9. `GET /api/health`, `X-Request-Id`, an `app.timezone` clock used by every entity. `POST /requests/{id}/cancel` with an optional reason; `DELETE` stays. (O1 to O4, C8)
10. New tests for each rule above, in the same style as the existing parallel-thread tests.

### Phase 2: front end

Hand-built system (not a landing-page template): a calm slate and sage palette with self-hosted fonts, light and dark, no stock photos on staff pages.

- **Warden board** (home): floors as rows, rooms as tiles, each bed a filled or empty square; click a tile for residents, close, move or vacate. Pending count and oldest wait on top.
- **Requests**: a dense table on desktop, cards on a phone; search, status tabs, the line position, "oldest waiting 6 days", multi-select to reject with one reason; the allocate dialog shows rooms of the preferred type first, labels the wrong ones, and asks for confirmation when the line is skipped.
- **Residents**: searchable table by name, room or floor, with move and vacate.
- **Rooms**: compact list with filters (type, floor, open or closed) and an edit panel that explains what it cannot change and why.
- **Student**: one clear status panel ("Your request is number 2 of 4", or "Room A-103, floor 1"), request history, available rooms by type.
- 44 px targets, visible focus, dark-mode contrast fixed, no sideways scroll at 390, 768, 1024, 1440; Vitest unit tests; Playwright end-to-end tests with axe in both themes.

### Phase 3 and 4 (not proposed to build unless you ask)

Waiting list by gender or course, fees and deposits, check-in/check-out dates, roommate preferences, complaints and maintenance tickets, email or SMS when a request is decided, importing students from a spreadsheet. These need business rules that are not in the use case.

## 5. Questions that change what I build

| # | Question | My default |
|---|---|---|
| Q1 | May the warden close or change the type of a room while students live in it? | **No**: refuse and name the residents (vacate or move first). Capacity stays protected as now. |
| Q2 | If the room is not the type the student asked for? | **Allow, but make the warden confirm** and tell the student which type they got. |
| Q3 | If the warden approves someone ahead of the line? | **Allow, show how many were skipped, and record it.** (Alternative: refuse unless there is a reason, or enforce strict order.) |
| Q4 | Add "move to another room" for residents? | **Yes**, a warden-only action that keeps history. |
| Q5 | Should a rejected student be able to ask again straight away? | Today yes. **Keep.** |
| Q6 | Should the room list have a stay length (move-in, move-out date)? | Today there are no dates. **Leave out** for now (that is Phase 3). |

## 6. What I will not change

The URLs and fields already in use stay; every new field is added, not renamed. `DELETE /requests/{id}` stays. Room numbers, capacity limits (1 to 12), one room per student, one pending request, row locking, and the "students never see who lives in a room" rule stay as they are. No existing feature is removed. The demo accounts and seed data stay.

Nothing will be built until you approve. Say "approve" with your answers to Q1 to Q4, or tell me what to change.
