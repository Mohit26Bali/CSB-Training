# Event Registration: audit (Stages 1 to 4)

Read-only. No project file was changed. The backend ran on a throwaway in-memory database with the real database variables removed; both servers are stopped. The screenshots in `evidence/` were taken after my probes, so a few "Probe" events appear in the admin list.

## 1. Discovery

| | |
|---|---|
| Stack | Spring Boot 4.1.1, Java 17, JPA, JWT; React 19 + TypeScript + Vite + Tailwind, TanStack Query |
| Roles | `EMPLOYEE`, `EVENT_ADMIN` |
| Entities | `User`, `Event` (DRAFT, PUBLISHED, CANCELLED), `Registration` (CONFIRMED, WAITLISTED, CANCELLED) |
| Flow | admin drafts, publishes; employees register, or join the waitlist of a full event; cancelling a seat promotes the first person waiting; the admin sees participants and a dashboard |
| Seed | 2 admins, 26 employees, 14 events (published, draft, cancelled, full with a waitlist), 243 confirmed seats |
| Tests | 30 backend tests (21 service, 5 security, 3 settings, 1 context). No front-end or browser tests. |
| Already good | Safety pass (no default credentials), row lock on the event for registering, cancelling and capacity changes (parallel-thread tests), a unique (event, employee) constraint, per-user login lockout, field errors, capacity never below confirmed |

## 2. Audit findings

### Correctness (the ones that leave people uninformed or double-booked)

| # | Finding | Evidence |
|---|---|---|
| C1 | **One employee can hold seats at two events that overlap in time.** Registered for 10:00 to 12:00 and 11:00 to 13:00 on the same day: both CONFIRMED. Nothing warns them or the admin. | probe: `register B (overlaps A)` 201 |
| C2 | **Rescheduling an event is silent.** The admin moved "Probe A" from 17 January to 16 February with a registrant: 200, and the registrant's start time changed with no notice and no record that it had moved. | probe: `move A to next month` 200 |
| C3 | **Cancelling an event makes the registrations vanish.** After "Probe B" was cancelled, it simply disappeared from the employee's My registrations; the response for the list has no cancelled entries and no reason. The employee finds out only by noticing the absence. | probe: `after cancel, my registrations` has no Probe B |
| C4 | **A waitlist promotion is silent.** When a seat is freed the first person waiting becomes CONFIRMED, but nothing records when or says so; the employee sees a changed badge only if they happen to look. | probe: no `promotedAt` field |
| C5 | **A registration's cancellation keeps no author or reason**, and an admin has no way to remove one person (for example someone who left the company) without cancelling the whole event. | `Registration`, `AdminController` |
| C6 | Times come from the machine's clock with no configured time zone (`LocalDateTime.now()` in the entities, services and seeder). "Has the event started" and the waitlist order follow the server's zone. | `RegistrationService`, `EventService`, entities |
| C7 | Cancelling and registering again puts the person at the back of the waitlist (documented and deliberate). Kept. | README |

### Scale and performance

| # | Finding |
|---|---|
| S1 | **Nothing is paged**: events, admin events, participants and `registrations/my` return everything; `page` and `size` are ignored (`size=2` returned all 14). |
| S2 | **Every event list loads every active registration in the system** to count seats (`countsByEvent`), and an employee's list then loads them all again and filters by username in Java. With thousands of registrations each page view reads all of them, including other people's rows. |
| S3 | Search and category filtering are done in memory after loading every published event. |
| S4 | The admin cannot search events or participants; the admin events page is 2,635 px tall. The waitlist place is worked out by loading the whole queue and using `indexOf`. |

### Operations

No `/api/health` (401), no `X-Request-Id`, no configured clock. Registration cancel is `DELETE` only and cannot carry a reason.

### Security checks (all passed)

Wrong role 403, no token 401, a past event refused for creation, end before start refused, capacity 0 refused, over-long title refused, search with `%` treated as text, duplicate registration refused (409), a full event refused unless the waitlist is chosen. No secrets in the repository after the safety pass.

## 3. Front end

Measured in Microsoft Edge at 1440, 768 and 390 px, plus dark mode at 1440.

| Check | Result |
|---|---|
| Sideways scroll | none at any size |
| Axe (WCAG 2.2 AA) | **colour-contrast failures on the dashboard (14) in light and dark**, and 1 on My registrations in dark |
| Touch targets under 44 px | every page: 4 to 53 per page (53 on the admin events page) |
| Console errors | none |

Design problems seen:

1. **A stock-photo banner on every page** pushes the work down 190 px, and the same yoga photo is reused for two different events: the picture says nothing about the event.
2. **The admin's event list is one long page of cards** (2,635 px) with five actions each and no search; **the dashboard's 14 contrast failures** are in its seat bars and labels.
3. **Employees see no clash, no change and no outcome**: nothing for C1 to C4.
4. **Employee list is a grid of photo cards**: three per row, no way to see the day at a glance, and no "my seats" state beyond a badge.
5. Fonts load from a web service; **no unit tests or browser tests**.

## 4. Recommendations

### Phase 0 and 1: backend (the same pattern as Hostel and Parking)

1. **Clash check**: registering for an event that overlaps one the employee already holds (confirmed or waitlisted) is allowed only when the employee confirms (`allowOverlap: true`); without it the response is a `409` that names the other event. The event lists carry `clashesWith` for the caller. (C1, Q1)
2. **Cancelling an event** takes an optional reason (`POST /admin/events/{id}/cancel`, `PUT` stays). The event keeps `cancelReason` and `cancelledAt`; employees keep seeing their registration, marked "Event cancelled" with the reason, in a new `cancelledByOrganiser` state in the response; confirmed seats and waitlist are released as now. (C3, Q2)
3. **Rescheduling** records `rescheduledFrom` and `rescheduledAt` when the start, end or venue changes on an event that has registrations; those employees see "Moved from …" until the event starts. (C2, Q2)
4. **Waitlist promotion** records `promotedAt` on the registration; the employee sees "You got a seat on …". (C4, Q3)
5. **Who and why** on a registration's cancellation (`cancelledBy`, `cancelReason`), and an admin can **remove one participant** with a reason (`POST /admin/registrations/{id}/remove`), which promotes the waitlist as a cancel does. (C5, Q4)
6. Optional `page`/`size`/`search` on every list in SQL: events (status, category, text), admin events, participants (name), the employee's registrations (upcoming or past); seat counts by grouped SQL for the page's events only; waitlist places by one ids query. (S1 to S4)
7. `GET /api/health`, `X-Request-Id`, an `app.timezone` clock, `POST /registrations/{id}/cancel` with an optional reason (`DELETE` stays). (C6, operations)
8. Tests for each rule, including parallel ones (two employees clash-registering at once, removing a participant while someone else cancels).

### Phase 2: front end

Hand-built system with the same kit as the finished projects, in a deep-plum and warm-grey palette, self-hosted fonts, light and dark, contrast checked, no stock photos. Event type is shown with a plain glyph and the word, not a photograph.

- **Employee: Upcoming** as a day-by-day agenda (a list grouped by date), with search, category chips and a "mine" filter; each row shows time, venue, seats left as a bar *and* words, and one clear action (Register, Join waitlist, Cancel); a clash is shown on the row and confirmed in the dialog.
- **Employee: My registrations**: what changed first (promoted from the waitlist, rescheduled, cancelled by the organiser with the reason), then upcoming, then past.
- **Admin: Events** as a searchable table on desktop and cards on a phone, with status tabs and paging; **Event page** with details, edit, publish, cancel with reason, and a participant table (search, remove with reason, export to CSV); **Dashboard** with seats, waitlists and what needs attention (events that are full, drafts, events starting this week), with contrast fixed.
- 44 px targets, visible focus, no sideways scroll at 390, 768, 1024, 1440; Vitest unit tests; Playwright end-to-end tests with axe in both themes.

### Phase 3 and 4 (not proposed to be built unless you ask)

E-mail or push notifications, calendar invitations, a registration deadline, ticket or QR check-in, attendance reports, recurring events, per-event approval of each registration, guests and plus-ones. They need business rules the use case does not give.

## 5. Questions that change what I build

| # | Question | My default |
|---|---|---|
| Q1 | An employee registers for an event that overlaps one they already hold? | **Allow only after a confirmation**, and mark the clash on both lists. (Alternative: refuse outright.) |
| Q2 | When an event is cancelled or rescheduled, what do registered employees see? | **They keep the registration, marked "Event cancelled" with the admin's reason, or "Moved from …"** until the event starts. |
| Q3 | Waitlist promotion? | **Record when, and show "You got a seat on …"** (no e-mail). |
| Q4 | May an admin remove one participant, and export the participant list? | **Yes, with a reason for removal, and a CSV download.** |
| Q5 | Registering again after cancelling goes to the back of the waitlist (today's rule)? | **Keep.** |

## 6. What I will not change

Existing URLs and fields stay; new fields are added, not renamed. `DELETE /api/registrations/{id}` and `PUT /api/admin/events/{id}/cancel` stay. Categories, the capacity limits (1 to 5000), one registration per employee and event, the row lock and parallel tests, and the rule that started events cannot be edited or cancelled stay. No feature is removed. The demo accounts and seed data stay. One ordering note: as in Hostel and Parking, a registration list will put what changed first.

Nothing will be built until you approve. Say "approve" with your answers to Q1 to Q5 (or "yes to all"), or tell me what to change.
