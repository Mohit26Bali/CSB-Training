# Project 16: Library Book Reservation and Issue ("Library Desk") — audit and redesign proposal

Status: **Stages 1 to 4 complete. Waiting for approval (Stage 5). No source code was changed during this audit.**
Reviewed: 2026-12-07. Folder: `Hackathon/library`. Source case: use case 16 (`docs/USECASE.md`).

Legend: **Confirmed** = reproduced on the running app, measured, or read directly in the code (said which). **Question** = needs a
business decision; no rule has been invented. Priorities: Critical, High, Medium, Low.

---

## 1. Summary

The core works: unavailable books cannot be reserved, a member cannot reserve the same book twice, returned books free their copy at
once, and copies are protected by row locks that are tested with parallel threads. The safety defaults (signing key, database
credentials, demo data) were fixed in commit `6ac534a`.

In order of importance:

1. **A reservation can hold a copy for ever, and the librarian cannot release it (High).** There is no pickup deadline and no desk cancel: the librarian's attempt got `403`. 6 demo reservations are already older than today.
2. **A member with an overdue book can still be handed more books (High, needs an answer).** Reserving is blocked for them, but a reservation made earlier is issued without a check.
3. **The dashboard says "Fines collected", but nothing records a payment (High).** The number is fines charged. The member screen says "fine paid" for the same reason.
4. **Data entry is loose (Medium):** "fiction" and "Fiction" became two categories, a wrong ISBN check digit and a book published in 2099 were accepted, and searching for `--` returns every book.
5. **The screens carry the template's weaknesses (Medium):** the catalogue is 8,007 px tall on a phone with 48 small controls, the Books page has 44, and the librarian's list has 7 contrast failures.
6. **A stranger can lock the librarian out (Medium).**

Nothing needs a rewrite.

---

## 2. What the project is

**Purpose:** members search and reserve books; the librarian hands them over, takes them back and records fines.
**Roles:** `MEMBER`, `LIBRARIAN`.
**Stack:** Spring Boot 4, Java 17, JPA, MySQL (H2 in tests), JWT; React, TypeScript, Vite, Tailwind, TanStack Query. Ports 8116 and 5116.
**Data:** users, books (ISBN, category, number of copies), loans (reserved, issued, returned or cancelled, due date, fine). Availability is worked out from the loans, never stored.
**Settings:** a 14-day loan, a fine of 5 rupees a day, at most 3 books per member (`app.library.*`).
**Screens:** member: Catalogue, My shelf. Librarian: Desk, Reservations and loans, Books.

### Rules confirmed in `LibraryService`
No free copy, no reservation; one active reservation or loan per member per book; at most 3 held and none while a book is overdue; only the owner cancels a reservation, only a reservation can be issued, only an issued book can be returned; the fine is charged at return; copies cannot be lowered below those held; ISBN unique.

---

## 3. Findings

### 3.1 Business logic

| ID | Priority | Finding |
|---|---|---|
| B1 | **High** [Confirmed live; Q1] | **Stale reservations hold stock.** A reservation never expires and only the member can cancel it. The librarian's cancel returned `403`. 6 of the demo reservations are already older than today. A member who never comes blocks the copy, and when the last copy is held nobody else can reserve it. |
| B2 | **High** [Confirmed live; Q2] | **An overdue member was issued a book.** `aarav.sharma` has an overdue book and a reservation; the librarian issued it (`200`). The rule "no reserving while overdue" is bypassed by reserving first. |
| B3 | **High** [Confirmed on screen; Q3] | **"Fines collected" is not collected.** It is the sum of fines charged at return; no payment is recorded, waived or chased. The shelf also says "fine paid". The figure was 55. |
| B4 | Medium [Confirmed live; Q3] | **The fine has no ceiling.** It grows 5 rupees a day for ever (45 on the worst demo book today). |
| B5 | Medium [Confirmed absent; Q4] | **No renewal.** A member must return and reserve again. |
| B6 | Medium [Confirmed absent; Q5] | **No lost or damaged state.** A lost book stays "issued", fines grow, and its copy is never removed from the count. |
| B7 | Medium [Confirmed absent; Q6] | **No waiting list:** when every copy is out, members can only come back and try again. |
| B8 | Medium [Confirmed absent; Q8] | **A book cannot be withdrawn.** There is no delete or hide; the minimum is one copy. |
| B9 | Medium [Confirmed live] | **Categories split by spelling:** adding "fiction" and "Fiction " produced two categories in the filter. |
| B10 | Low [Confirmed live] | An ISBN with a wrong check digit was accepted; a book published in **2099** was accepted. (The demo ISBNs all have correct check digits.) |
| B11 | Low [Confirmed live] | Searching for `--` returns all 37 books (and counted 41 of 37 once my probes were added): the dashes are stripped from the term and an empty match is true. |
| B12 | Low [Confirmed in code] | "Today" is the server's date, so due dates and fines depend on its time zone. |
| B13 | Low [Confirmed absent; Q7, Q10] | One loan period and limit for everyone; no notice that a book is ready or due. |
| B14 | Positive | Four concurrency tests with parallel threads; availability cannot drift. |

### 3.2 Security

| ID | Priority | Finding |
|---|---|---|
| S1 | Medium [Confirmed live] | Lockout by username only: five wrong guesses locked the librarian out for 15 minutes, correct password included. |
| S2 | Medium [Confirmed] | The production build contains the demo usernames and passwords and buttons that fill them in. |
| S3 | Low [Confirmed] | Fonts from Google at runtime. |
| S4 | Medium [Question Q9] | Anyone can register as a member; a library normally has enrolled members. |
| S5 | Low [Confirmed] | Token in `sessionStorage`; `ddl-auto=update`; no registration limit. |

### 3.3 Backend, database and performance

| ID | Priority | Finding |
|---|---|---|
| P1 | Medium [Confirmed in code] | The catalogue, the librarian's loans and the dashboard load **every book and every loan** and filter in memory (37 books and 44 loans today: 10 KB and 17 KB). Every catalogue search reads all holding loans twice. |
| P2 | Low [Assumption] | No indexes declared for the loan queries by book, member and status. Check on MySQL. |
| P3 | Low [Confirmed] | No health check and no request id. |
| P4 | Low [Confirmed] | The dashboard adds up every loan ever to get the fines figure. |

### 3.4 Front end, UX and accessibility (Edge, 1440 and 390 px; axe WCAG 2.2 AA, light mode)

| ID | Priority | Finding |
|---|---|---|
| U1 | **High** [Confirmed, measured] | **The catalogue is 8,007 px tall on a phone** (3,167 on a laptop) with **48 controls under 44 px**, below a 160 px photo banner. Category filters are a row that scrolls sideways. |
| U2 | Medium [Confirmed, measured] | **Books page:** 44 controls under 44 px, 5,969 px tall on a phone. |
| U3 | Medium [Confirmed, measured] | **Reservations and loans:** 7 colour-contrast failures; the 18 small controls include the filter tabs. |
| U4 | Medium [Confirmed in code] | Dialogs close on an outside click and lose what was typed; the filter buttons claim to be tabs without panels. |
| U5 | Medium [Confirmed on screen] | The librarian's list gives no sense of urgency: no waiting time on reservations, and no warning that the member has an overdue book. |
| U6 | Low [Confirmed] | Whole-page photo banners over every page. |
| U7 | Positive | Generated book covers (no image files), overdue shown in words and colour, a confirmation before taking a return that states the fine. |

### 3.5 Engineering

| ID | Priority | Finding |
|---|---|---|
| T1 | Medium [Confirmed] | 31 backend tests exist; **no front-end or browser tests**, no CI. |
| T2 | Low [Confirmed] | `tsc` clean; `oxlint` reports warnings (5 lines). |

---

## 4. Questions needing a business answer

| # | Question | Affects |
|---|---|---|
| Q1 | How long may a reservation wait at the desk before it lapses? Who releases it, and does the member get a warning? | B1 |
| Q2 | Should the desk be **blocked** from issuing to a member with an overdue book, or only warned? | B2 |
| Q3 | Are fines paid at the desk? Should payment be recorded, waived, or capped (for example at the price of the book)? | B3, B4 |
| Q4 | May a member renew, how often, and not if someone is waiting? | B5 |
| Q5 | What happens to a lost or damaged book: fine, replacement cost, copy removed? | B6 |
| Q6 | Should members be able to join a waiting list for a book with no free copy? | B7 |
| Q7 | Are loan periods or limits different for students and staff, or by category? | B13 |
| Q8 | How is a book retired from the catalogue? | B8 |
| Q9 | Who may become a member: anyone, or only people enrolled by the library? | S4 |
| Q10 | Which notification channel exists (e-mail, SMS) for "ready for pickup" and "due soon"? | B13 |

---

## 5. Recommended roadmap

Existing request shapes stay; changes are additive unless marked.

* **Phase 0 (safety):** S1 (lockout per username and address), S2 (demo logins in development builds only), S3 (own fonts).
* **Phase 1 (correctness):**
  * **The librarian can cancel a reservation** (new `PUT /api/librarian/loans/{id}/cancel`, with an optional reason the member sees); each reservation shows how long it has waited. No automatic expiry until Q1 is answered.
  * **A warning, not a block, when issuing to a member with an overdue book** (new field on the loan: `memberHasOverdue`). Blocking waits for Q2.
  * **Honest wording:** "Fines charged" instead of "Fines collected", and "fine charged" instead of "fine paid". No behaviour change.
  * B9: a category is matched ignoring case and spaces, and the existing spelling is used. B10: ISBN check digit verified, and a publication year no later than next year (**both refuse input that is accepted today; please confirm**). B11: fix the search.
  * B12: due dates and fines use the library's own time zone (`APP_TIMEZONE`).
  * P1: filtering and paging in the database for the catalogue and the loans (optional `page`/`size`; without them the API answers as before); the dashboard counts in SQL. P3: `/api/health` and `X-Request-Id`.
  * Tests with each.
* **Phase 2 (redesign):** U1 to U6 with the design system used for the last four projects; unit and browser tests.
* **Phase 3 (needs answers):** B1 expiry, B2 blocking, B3 and B4 payments and a cap, B5 to B8, B13, S4.
* **Phase 4 (quality):** migrations, cookie sign-in, Docker and CI.

---

## 6. UI/UX proposal

Taste Skill rules as before: operational screens use its system rules, not its landing-page rules. Own fonts, square cards, 44 px targets, no photo banners over content. Book covers stay (they identify a book). Accent: a **library ink-blue**, to stay distinct from the four earlier projects (shade chosen to pass contrast in light and dark).

* **Catalogue:** a search box, a category menu instead of a sideways chip row, "Only books I can reserve now" as a proper switch; compact result rows with cover, title, author, copies free and one Reserve button; 20 at a time.
* **My shelf:** what needs action first (overdue with the fine so far, ready at the desk), then on loan with due dates, then history a page at a time.
* **Desk (the librarian's main screen):** a work queue: *Waiting at the desk* (longest first, with days waiting and Issue / Cancel), *Overdue* (member, days late, fine so far, Take return), then loans due soon. A member with an overdue book is flagged on their reservation.
* **Books:** a list with edit in a dialog, copies shown as "3 of 4 in".
* **Shell:** side rail for the librarian with the number to hand over; a menu on phones.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Normalising categories changes the stored spelling of new books | Only new and edited books are matched; existing rows are not rewritten |
| The ISBN check digit refuses books that were accepted before | The demo data already passes; existing rows are untouched |
| Counting in SQL and the new cancel path must keep the row locks | Reuse the existing lock-then-load helper; parallel tests stay |

---

## 8. What was verified, and what was not

**Verified:** read the service, entities, repositories and main screens; ran the app on in-memory H2; reproduced B1, B2, B3, B9, B10, B11 and S1 through the API and the screen; measured every page at two widths; checked a production build for demo passwords; `tsc` clean. Servers stopped afterwards; no page errors. The 31 backend tests were counted, not re-run, for this audit.

**Not verified:** MySQL; the Postman collection; dark mode; real devices and screen readers.

**Files created by this audit:** this document and screenshots in `docs/review/evidence/`.

---

## 9. Decisions needed

1. Approve Phases 0 to 2?
2. Is it acceptable to refuse ISBNs with a wrong check digit and publication years later than next year (B10)?
3. Is a **warning** (not a block) the right Phase 1 behaviour for issuing to a member with an overdue book (B2)?
4. Any answers to Q1 to Q10 you already know (Q1 and Q3 matter most).
