# Project 01: Food Delivery ("Spice Route") — completion report

Covers Stages 6 and 7: the roadmap phases approved in `01-food-delivery-audit.md` that do not depend on business answers (Phases 0, 1 and 2), implemented, tested and checked in a real browser.
Phase 3 (features that wait for your answers to Q1 to Q11) and Phase 4 (quality extras) are **not** started.

Date: 2026-11-29. Commits (local, nothing pushed): `0fb6d8c` Phase 0, `1ec9d0c` + `2aea671` Phase 1, then the Phase 2 commit.

---

## 1. Summary

| | Before | After |
|---|---|---|
| Credentials in the repository | a default MySQL password, a default JWT key, demo accounts seeded by default | none; the app refuses to start without them and says which are missing |
| Live board request | all 158 orders, 137 KB, every 10 s | open orders only, 7 KB (95% smaller), history a page at a time |
| Phone: cart | 8,345 px down an 8,793 px page, no indicator, page scrolled sideways | cart button with a count, a "View cart" bar, a cart page; no sideways scroll |
| Controls under 40 px on the menu page | 39 | 0 (every page, four widths) |
| Price changed while a cart was open | charged a price the customer was never shown | shown in the cart and at checkout; a stale checkout is stopped |
| Double-clicked "Place order" | a 30 s guess on the last order | an idempotency key: one order, retries get the same one |
| Tests | 24 backend | 53 backend, 18 front-end unit, 39 browser (Edge) |
| Accessibility | not measured | axe (WCAG 2.2 AA): 0 violations on every page, light and dark |

---

## 2. What was done, against the audit

Status: **Done**, **Partly**, **Waiting** (needs a business answer), **Later** (Phase 4 or beyond the approved scope).

### Security
| ID | Status | What changed |
|---|---|---|
| S1 default DB password | Done | no default; `DB_USERNAME`/`DB_PASSWORD` required; a `dev` profile for laptops; removed from the README. **Rotate the MySQL root password anyway** (it was in the project files; it is not in git history, because it was removed before the first commit, but see section 5) |
| S2 default JWT key | Done | `JWT_SECRET` required outside the `dev` profile |
| S3 demo seed on by default | Done | off unless `SEED_DEMO_DATA=true` or the `dev` profile; the front end drops the demo passwords from production builds |
| S4 lockout by username | Done | limits per username **and** address, plus per address overall; the real owner on another address is not locked out |
| S5 open registration | Partly | the login is throttled per address; registration itself has no limit yet (needs Q9) |
| S6 token in sessionStorage | Later | Phase 4 (cookie auth) |
| S7 no migrations | Later | Phase 4 (Flyway). New tables, columns and indexes were added through the existing `ddl-auto=update` |
| S8 reason in the URL | Done | `POST /api/orders/{id}/cancel` with a body; the old `DELETE` still works |
| S9 Google Fonts | Done | two self-hosted variable fonts; no request leaves the app |
| S10 stale comment | Done | |

### Business rules and functional gaps
| ID | Status | What changed |
|---|---|---|
| B2 cart prices go stale | Done | the cart compares itself with the live menu (on load, every minute, before placing); changed prices are updated and announced |
| B3 sold-out dish in the cart | Done | flagged, kept visible, blocks checkout until removed |
| B4 double-click heuristic | Done | `Idempotency-Key`: `201` then `200` with the same order; the old guard remains for clients without a key |
| B5 time zones | Done | order times carry the restaurant's offset (`app.timezone`, default `Asia/Kolkata`); stored values are unchanged, so no data migration |
| B6 audit trail | Done | every status change is written to `order_events` (who, when) |
| B1, B7, F1 to F5 | Waiting | Q1 to Q11 |
| F6 kitchen conveniences | Partly | quick-pick reject reasons and order-age timers are in; the timer limits are **display defaults, not a rule** (see 4) |
| B8, U9 (saved addresses, re-order) | Later | optional extras |

### Backend, database and performance
| ID | Status | What changed |
|---|---|---|
| P1 live board | Done | `scope=open`; filtering and paging in SQL |
| P2 dashboard | Done | SQL aggregates; only the last seven days are read row by row |
| P3 paging | Done | `page`/`size` on the board and on My orders; default behaviour unchanged |
| P4 indexes | Done in code | `(status, createdAt)` and `(customer, id)` on orders, a unique `(customer, idempotencyKey)`; **to verify on MySQL** (`SHOW INDEX`), I ran on H2 |
| P5 health and logs | Done | public `/api/health`; an `X-Request-Id` on every response and every log line |

### Front end
| ID | Status | What changed |
|---|---|---|
| U1 phone ordering | Done | cart button with count, sticky "View cart" bar, cart page, checkout page |
| U2 banners | Done | removed; compact titles; the kitchen board is the whole screen |
| U3 tap targets | Done | 44 px minimum on every page (tested at 390, 768, 1024, 1440) |
| U4 contrast | Done | tokens chosen for AA; axe passes light and dark; no words over photographs |
| U5 dialogs | Done | focus trap, scroll lock, focus returns, no backdrop-dismiss on forms |
| U6 tabs | Done | toggle buttons with `aria-pressed`, a switch role for on/off |
| U7 copy | Done | "New here?"; whole-rupee prices; one control for "Vegetarian only" |
| U8 dark mode overrides | Done | semantic tokens; dark mode redefines them |
| U10 template identity | Done | own type, palette, shapes and layout; the generator's look is gone |
| T1 version control | Done | committed locally |
| T2 front-end tests | Done | 18 unit and 39 browser tests |
| T3, T5 | Later | Docker, CI, OpenAPI |

---

## 3. Verification

Everything below was run in this session.

* **Backend:** `./mvnw test` on in-memory H2, **53 tests pass** (24 original, 29 new: paging, board filter, idempotency including five parallel retries, history, time offset, login throttling, health and request ids, required settings).
* **Front end:** `tsc -b` clean; `npm test` **18 pass**; `oxlint` 3 warnings (one existed before: `RequireRole`; two are the "latest value in a ref" pattern in `CartProvider`).
* **Browser, `npm run e2e`:** **39 pass** in real Edge: customer flow (11), kitchen (6), layout at four widths on every page (12), axe WCAG 2.2 AA light and dark (6), dialogs and keyboard (4).
* **Old request shapes** replayed against the running server: register, place without a key, `DELETE` with a query reason, the unpaged board, status steps, dashboard, roles. All still answer as before (23 checks).
* **Production build:** no demo passwords, no Google font hosts, six local font files.
* **Without credentials:** starting the app with no environment variables stops at once with `Missing required setting(s): DB_PASSWORD, DB_USERNAME, JWT_SECRET ...` and makes no database connection.

Screenshots: `evidence/after-*.png` next to the earlier `current-*.png` for comparison.

### Not verified
* **The Postman collection was not run.** There is no Postman CLI on this machine's PATH, and a Newman download was blocked. The substitute above replays the same request shapes. Run `postman collection run docs/postman/Food.postman_collection.json` yourself against the backend.
* **MySQL:** every run used H2. The new indexes and the unique constraint, and `ddl-auto=update` adding the new column and table to an *existing* MySQL database, should be checked on MySQL.
* Real touch devices, a screen reader (axe covers the automatable part only), and contrast by a person's eye.

---

## 4. Decisions and defaults to confirm

* **Kitchen timers:** amber after 15 minutes, red after 30, both labelled in words ("22 min · waiting", "35 min · late"). These are in `src/config.ts` (`kitchen`). The restaurant has not said how long is too long (audit Q3); confirm or change the numbers.
* **Restaurant time zone:** `Asia/Kolkata` is assumed (`APP_TIMEZONE`).
* **Visual direction:** my reading of the Taste Skill for an app. Customer screens use its "place" rules (photography leads, one accent, square cards, 44 px targets, visible labels); the kitchen screens use only its system rules (tokens, density, contrast). Its landing-page rules (hero entrance, one section per screen, award-style moments) were not applied. The skill is not installed here; I read its public repository as reference and did **not** run its scripts or its gate.
* **The front end is detached from the generator** (`tools/apply_look.py`); re-running it would undo the redesign. The README says so.

---

## 5. Things that need your attention

1. **I touched your real local MySQL once, by mistake.** While checking that the app refuses to start without credentials, my first test still found `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` set as permanent user environment variables on this machine, so the app started against your real local MySQL for about a minute. Demo seeding was off, so **no rows were inserted**, but Hibernate's `update` mode may have created the `food_delivery` database or missing tables if they did not exist. Every later run used in-memory H2 or had those variables removed. Nothing was dropped or changed.
2. **Those environment variables mean the app will start for you without `run-dev`**, using the stored values. That is fine for your laptop; the point of the change is that nothing is stored in the repository.
3. **Breaking changes, by design:** outside the `dev` profile the app needs `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET`; the demo accounts exist only with the `dev` profile or `SEED_DEMO_DATA=true`.
4. **The same default password is still in the other 19 Hackathon projects** (`application.properties` and their READMEs) and in `Hackathon/README.md`. I changed only Project 01.
5. **Deleted:** `public/banner/*.jpg` (five unused decorative photos) and `src/look.ts`. Two of the three login photos are now unused.
6. **Nothing is pushed.** The remote `origin` of this repository is `CSB-Training`; push when you are ready.

---

## 6. Decision: Phase 3 and 4 skipped

On 2026-11-29 the owner decided to skip Phase 3 (staff accounts, opening hours and pause, delivery rules, notifications, revenue definitions) and Phase 4 (migrations, cookie auth, Docker and CI, OpenAPI, registration rate limit). They are recorded as known limitations in the README. Project 01 is closed. What remains are the owner's own checks from section 5 and the earlier note: rotate the MySQL password, run the Postman collection, check indexes on MySQL, and push.

## 7. If the work is ever picked up again

Phase 3 starts when you answer the questions that block it: opening hours and a pause switch (Q1), who creates kitchen accounts (Q2), what happens to a READY order that is never delivered and how long an unaccepted order may wait (Q3), revenue definitions (Q4), delivery areas and times (Q5), notifications (Q6). Phase 4: Flyway, cookie auth, Docker and CI.
