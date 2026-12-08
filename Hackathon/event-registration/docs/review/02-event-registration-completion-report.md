# Event Registration: completion report

Follows `01-event-registration-audit.md`. You approved it with "yes to all five" (Q1 to Q5). Phases 0, 1 and 2 are built and tested. Phases 3 and 4 were not proposed to be built (see the end).

## What changed

### Backend (commit `87cf1a7`, plus one small endpoint in the front-end commit)

| Audit item | Result |
|---|---|
| C1 / Q1 two overlapping events | Registering for an event that overlaps one the employee holds (confirmed or on a waitlist) is refused with a `409` that names the other event, unless `allowOverlap: true`. Back-to-back events do not clash. Cancelled events and cancelled seats do not count. The check runs under a lock on the employee, so two registrations sent in the same instant cannot both pass (tested with parallel threads). The event lists carry `clashesWith` for the caller. |
| C3 / Q2 cancelled event | `POST /admin/events/{id}/cancel` takes a reason (`PUT` stays). Each person registered or waiting keeps the registration, marked as ended by the organiser (`cancelledByOrganiser`), with the event's `cancelReason`, for 30 days. |
| C2 / Q2 moved event | When the start, end or venue of a published event with registrations changes, the event keeps `previousStartsAt`, `previousVenue` and `changedAt` (the first original is kept if it is moved again). An edit that moves nothing, or an event nobody registered for, leaves no trace. |
| C4 / Q3 waitlist promotion | `promotedAt` is recorded on the registration and returned, so the employee sees when they got a seat. |
| C5 / Q4 who and why, removal | Cancelling a registration records `cancelledBy`, `cancelReason`, `cancelledAt`. `POST /admin/registrations/{id}/remove` removes one participant with a required reason; a freed seat goes to the first person waiting (tested against a self-cancellation at the same moment). |
| C6 clock | `app.timezone` (default `Asia/Kolkata`); times are cut to microseconds so what is stored equals what is compared. |
| S1 to S4 paging and search | Optional `page`/`size`/`search` on every list, in SQL: upcoming events (with category), admin events (status, title or venue), participants (name, username), the employee's registrations (scope all, upcoming or past). Seat counts come from one grouped query for the events on the page, so an employee's list no longer loads everyone's registrations. Waitlist places come from one ids-only query. Without `page` every list still returns everything. |
| Operations | `GET /api/health`; `X-Request-Id` on every response and log line; `POST /api/registrations/{id}/cancel` with an optional reason (`DELETE` stays); `GET /api/admin/events/{id}`; the dashboard also reports full events, drafts, and events starting this week. |
| Q5 | Registering again after cancelling still goes to the back of the waitlist (kept). |

Existing URLs and fields are unchanged; everything new is an addition. One behaviour differs for existing callers, as intended: an employee's registration list now includes the ones an organiser ended in the last 30 days, and is ordered by event start.

No existing test needed changing.

### Front end (Phase 2)

Rebuilt by hand with the same design system as the other finished projects, in a deep-plum palette with self-hosted fonts, light and dark. The stock photos (banners, login photos, one photo per category) are gone, and the dashboard's contrast failures are gone with them.

- **Upcoming events** as a day-by-day agenda: time, venue, seats as a bar *and* in words, your own status, the clash and the move written on the row, one clear action. A clash is confirmed in a dialog before the second seat is taken. Search, category chips, "only events I am in", paging.
- **My registrations**: *What changed* first (a seat from the waitlist, a moved event with where it used to be, a cancelled event or a removal with the reason), then *Coming up*, then past events on request. Cancel takes an optional reason.
- **Admin dashboard**: numbers, what needs attention, and the events to come with seat bars and words.
- **Events**: status tabs, search, paging, create a draft, edit (warns when people are registered), publish, cancel with a reason (says how many people are affected).
- **Event page**: details, seats, and the participants with search, paging, removal with a required reason, and a CSV download (formula-looking text is neutralised so a spreadsheet will not run it).
- Sign-in and register rebuilt; demo logins only in a development build (checked: not in the production bundle).

## Evidence

| Check | Result |
|---|---|
| Backend tests | **57 pass** (30 before; 27 new: clashes, the lock, cancelled and moved events, promotion, who and why, removal, paging, search with `%`, scopes, dashboard counts, new endpoints through the security chain) |
| Front-end unit tests | **13 pass** (display helpers, what-changed wording, CSV) |
| Browser tests (Edge, own backend on H2) | **43 pass**: every flow for both roles; axe WCAG 2.2 AA in light and dark on every page and dialog; layout at 390, 768, 1024, 1440 px with no sideways scroll and 44 px targets; keyboard: focus trap, Escape, skip link, phone menu; a CSV download read back |
| Postman CLI | **97 requests, 156 assertions, 0 failed**, run twice in a row on the same server. The original 55 requests pass unchanged, which shows the existing API contract is intact; 42 new requests cover the new behaviour |
| Build, type-check, lint | clean (one existing lint warning in the route guard) |
| Console errors during screenshots | none |
| Secret scan | no credentials in the changes; the production bundle has no demo passwords |

Screenshots are in `evidence/after-*.png` next to the original `current-*.png`.

Problems found and fixed on the way: a button name that read "Cancel event : title" (a stray space from hidden text), title links under 44 px on the dashboard and event list, a navigation badge that read "3 waiting" for events that need attention, and several test expectations that depended on where an earlier sign-in had sent the browser.

## Known limitations (recorded, not built)

- No e-mail or push notifications: people see what changed on My registrations, not in their inbox. No registration deadline, check-in or QR ticket, recurring events, guests, or calendar invitations; they need business rules the use case does not give.
- Registering again after cancelling goes to the back of the waitlist (kept as it was).
- Lists do not know their total, so they have Previous and Next instead of page numbers.
- New columns are added by Hibernate. **Please check on your own MySQL** after the first start: `events.cancel_reason`, `cancelled_at`, `previous_starts_at`, `previous_venue`, `changed_at`, and `registrations.promoted_at`, `cancelled_by`, `cancel_reason`, `cancelled_at`.
- Login throttling is in memory; the token is kept in `sessionStorage`.

## For you to do

- Push the new commits (I do not push).
- Rotate the MySQL root password if you have not; the old default is still in the public repository's history.
