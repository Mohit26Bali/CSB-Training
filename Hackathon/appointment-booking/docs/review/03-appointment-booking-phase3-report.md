# Appointment Booking ("Slotwise"): Phase 3 report

Follows `02-appointment-booking-completion-report.md`. All eleven business questions were answered with the suggested defaults.

## Before you run it on real data

* **Booking notes older than 90 days are erased the first time it starts**, and cannot be recovered. Back up first, or set `app.privacy.note-retention-days=0` to keep them.
* **Requests already pending get 24 hours** (or until 2 hours before their time) from that first start, then expire.
* **There is no administrator** unless you set `ADMIN_USERNAME` and `ADMIN_PASSWORD` (12+ characters). Demo data has `admin`.
* The enum columns are converted to text once on MySQL. This was only tested on H2: **try it on a copy first**.

## What was built

| Question | Result |
|---|---|
| Q1 admin | adds and disables providers, manages their times; never sees notes or who booked |
| Q2 limits | 5 upcoming in total, 2 per provider |
| Q3 unanswered | expires after 24 hours, or 2 hours before the start |
| Q4 reschedule | both sides, until the notice period; the other side agrees the new time |
| Q5 notice | per provider, default 2 hours; later cancellations allowed and marked late |
| Q6 outcomes | completed or no-show |
| Q7 lead time | 1 hour |
| Q8 schedule | weekly hours that make times, and blocked days; no types or fees |
| Q9 privacy | stated on the booking form, shown only to that provider, erased after 90 days |
| Q10 notices | inside the app |
| Q11 time zone | unchanged: one |

## Verification

* Backend: **70 tests pass** on in-memory H2 (was 58).
* Browser: **38 pass** (was 29), with the new screens checked at 390 and 1280 px, axe in light and dark.
* Front-end unit tests: 8 pass. `tsc` and build clean; one lint warning, as before.
* Postman CLI: **93 requests, 141 assertions, 0 failures** (two runs). The earlier 69 requests passed without changes.
* No demo passwords in the production build.

## Behaviour that changed

* A customer can now cancel inside the notice period; before, it was refused. One test was rewritten for this.
* Times less than an hour away are no longer offered, and the booking limits apply. Anyone already over a limit keeps what they have.

## Choices to check

* A **provider's** new time waits for the **customer** to accept it.
* **A moved appointment gives up its old time.** If the other side does not agree in time, the request expires and the customer has neither.

## Not verified

* MySQL; real devices and a screen reader; the scheduled jobs over a long run (their work is tested by calling it).
