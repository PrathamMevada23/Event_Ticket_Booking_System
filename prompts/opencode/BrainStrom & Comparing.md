# Final Design Review: Event Ticket Booking System

**Reviewer role:** Senior system design engineer (security, scalability, fault tolerance)
**Inputs:** `F1_ENGINEERING_DESIGN.md` (ChatGPT), `ClaudeDESIGN_REVIEW.md` (Claude), assessment PDF
**Goal:** Decide what to keep, what to reject, and what both documents missed before implementation starts.

---

## 1. Executive verdict

Both documents are above the average submission for this kata. They agree on the three decisions that matter most:

1. PostgreSQL, not MongoDB or SQLite.
2. One modular backend, not microservices.
3. An atomic database operation inside a transaction, not a read-check-write in application code.

The difference is temperament:

- **F1 is a strong engineering dossier.** It is thorough, honest, assessment-compliant, and security-aware. Its weakness is that it behaves like a design review for a production system with weeks of runway. It leaves too many decisions open and adds scope that will cost the candidate marks if it displaces concurrency tests or TDD evidence.
- **Claude is a strong delivery plan.** It forces one decision per question, cuts non-essential scope, and fixes several concrete edge cases. Its weakness is that some cuts remove cheap evidence (Docker, CI), some rules are invented rather than derived from the PDF, and it still misses operational fault tolerance and test-isolation details.

**Recommendation:** Do not choose one document. Use **Claude's decision discipline**, keep **F1's assessment-compliance and security sections**, and apply the corrections in this review. The resulting design should be a one-page decision log plus a short implementation plan, not another 15-section document.

### Scorecard for a two-day assessment

| Dimension | F1 | Claude | Merged + corrections |
|---|---:|---:|---:|
| Requirement coverage | 9 | 8 | 9.5 |
| Decision clarity | 5 | 9 | 9.5 |
| Concurrency correctness | 8 | 8 | 9.5 |
| Security | 8 | 7 | 9 |
| Fault tolerance | 5 | 4 | 9 |
| Test practicality | 7 | 7 | 9 |
| Assessment compliance | 9 | 7 | 9.5 |
| Scope / time realism | 5 | 9 | 9 |
| **Overall for this deadline** | **7** | **8** | **9.5** |

---

## 2. What F1 gets right (keep)

| Area | Why it matters |
|---|---|
| Correctly identifies overselling as the central risk | The assessment is not CRUD; booking and cancellation mutate related records. |
| Real PostgreSQL integration tests, separate connections | Mocked repositories cannot prove row locks, constraints, or isolation. |
| Concurrency and rollback test cases | These are the highest-signal tests in the submission. |
| Assessment compliance section | AI co-author trailers, raw `prompts/` history, fresh repo, `git bundle`, README **My AI Usage**. This is where many candidates lose marks. |
| Security depth | Server-side RBAC, Argon2id, JWT algorithm allowlist, admin bootstrap via env, no client-controlled roles, no stack traces. |
| Money as integer minor units | Avoids floating-point currency errors. |
| Honesty about limitations | No fabricated test counts, coverage, deployment, or performance claims. |
| API/status/error conventions | A consistent envelope and status mapping makes the frontend and tests simpler. |
| Data model and constraint guidance | Unique codes/emails, checks, foreign keys, indexes. |

F1's strongest sentence is the one about not claiming exactly-once retries without an idempotency design. That honesty is worth more than an invented guarantee.

---

## 3. Where F1 is weak (change)

1. **Decision paralysis.** Phrases such as "consider", "proposed", "optional", "subject to proof-of-concept", and "choose one policy before implementation" appear throughout. With two days left, every open decision is a tax. Convert the document into a decision log with one row per question and a single answer.
2. **Over-scoping.** Soft-delete/archival, rate limiting, observability, deployment, Docker, npm workspaces, refresh-token discussion, pagination, search-index caveats, and a Drizzle proof-of-concept all compete for time. Most are good engineering; none are mandatory. Cut them from the critical path.
3. **Cancellation algorithm is not concrete.** Section 7.2 says "establish a consistent lock order" and "re-read/validate", but does not show how to obtain the booking's `event_id` before locking the event, or how to avoid a booking-first/event-first deadlock. This is the hardest concurrency path; it needs pseudocode.
4. **Time semantics are left open.** F1 notices that a transaction-start timestamp can be stale after a lock wait, then defers the decision. That is a correctness trap, not an implementation detail. Pick the database clock and use `clock_timestamp()`, not `now()`.
5. **Deletion policy is over-engineered and internally ambiguous.** "Reject when confirmed bookings exist; preserve cancelled history using archival/soft deletion" mixes two policies. If you archive, every query must filter `archived_at`; if you hard-delete with cancelled bookings, you lose history. Claude's `ON DELETE RESTRICT` is simpler and safer for this deadline.
6. **Event-update policy is vague.** "Consider rejecting start-time changes with confirmed bookings" is not a decision. A start-time change alters cancellation eligibility and the terms under which the booking was made. Decide explicitly.
7. **No idempotency design.** F1 correctly refuses to claim exactly-once retries, but then leaves the double-booking-on-retry risk unresolved. At minimum, document it and describe the production fix.
8. **No operational fault-tolerance specifics.** There is no `lock_timeout`, `statement_timeout`, deadlock/serialization retry policy, 503 mapping, connection-pool sizing, health check, or graceful-shutdown sequence. For a "fault tolerance" pitch, these are table stakes.
9. **Test-isolation practicalities are missing.** Vitest runs test files in parallel by default. Truncating shared tables across parallel workers produces flaky integration tests. Specify serial integration tests or a schema-per-worker strategy.
10. **Toolchain risk is understated.** Drizzle "subject to an early proof-of-concept", npm workspaces, Argon2 native builds, and a GitHub Actions PostgreSQL service all add setup time. None are wrong; together they are a schedule risk.
11. **Coverage stance may undersell the submission.** F1 says coverage is diagnostic, which is true, but the PDF explicitly asks for high coverage with meaningful cases. Aim high on backend business rules and publish the real report; do not dismiss the metric.
12. **Auth token storage is left open.** In-memory versus `sessionStorage` versus `httpOnly` cookie is a security decision with different XSS/CSRF consequences. Pick one and document the trade-off.

---

## 4. What Claude gets right (keep)

| Area | Why it matters |
|---|---|
| One decision per question | Removes the biggest schedule risk in F1. |
| Raw SQL + `node-postgres` | The critical booking SQL stays visible and explainable; fewer moving parts than an ORM. |
| Database clock (`clock_timestamp()`) | Fixes the stale `now()` problem and gives one clock for all eligibility checks. |
| Event-first lock order | Prevents the common cancellation/deletion deadlock pattern. |
| `ON DELETE RESTRICT` for events with bookings | Database-enforced, preserves history, no new archived state. |
| Role read from the database on every request | Demotion takes effect immediately; no stale admin claim in the token. |
| Same-origin deployment | Removes CORS configuration and simplifies token handling. |
| Concrete edge cases | Wildcard escaping in search, unknown fields rejected, malformed IDs, duplicate code handling, generic login errors, strict input. |
| Realistic two-day plan | Backend and concurrency first, UI second, submission artifacts last. |
| Correct scope cuts | No refresh tokens, no caching, no Playwright requirement, no microservices. |

Claude's best contribution is not a new architecture; it is the discipline to stop designing and start deciding.

---

## 5. Where Claude is weak (change)

1. **It cuts cheap evidence.** A PostgreSQL-only `docker-compose.yml` is about fifteen lines and makes reviewer setup one command. A minimal CI workflow is also inexpensive once scripts exist. Claude removes both; keep them if the core is done. They strengthen reproducibility, which the assessment values.
2. **Fixed category list may reject valid input.** The PDF says "category (e.g., concert, conference, sports, theatre)". "e.g." means examples, not an exhaustive enum. A reviewer may create a "workshop". Use normalized free text with suggested values, or at least allow an "other" category; do not hard-reject a reasonable value.
3. **"An event that has started cannot be edited" is invented.** The PDF does not say this. It may block legitimate admin corrections and is not required. Prefer: allow edits to non-critical fields; restrict `starts_at` changes when confirmed bookings exist; keep inventory out of the update endpoint. Document the policy as a choice, not a requirement.
4. **Hiding past events from admins creates a blind spot.** Once an event starts, it disappears from the admin list. Admins can no longer view or manage it. Add an admin-only `?scope=all` (or a separate admin list) or explicitly document that only upcoming events are manageable.
5. **No start-time-change policy with existing bookings.** Claude blocks edits after an event starts but allows moving a future event's start earlier or later while confirmed bookings exist. That changes cancellation eligibility and booking terms. Decide: reject `starts_at` changes when confirmed bookings exist, or allow only later movement and document it.
6. **No idempotency.** Claude mentions idempotency keys only in the "at real scale" interview answer. That is acceptable if the limitation is documented, but the gap should be explicit.
7. **No rate limiting.** Removing it entirely leaves the login and registration endpoints open to brute force. A minimal auth throttle is cheap; if omitted, document it as a deliberate limitation, not an oversight.
8. **No token-storage decision.** Section 3.7 says what the token contains, not where the browser stores it. `sessionStorage` and `httpOnly` cookies have different XSS/CSRF trade-offs. Pick one.
9. **No operational timeouts or retry mapping.** Lock order prevents most deadlocks, not all. Add `lock_timeout`, `statement_timeout`, and mappings for `40P01`, `40001`, `55P03`, and `57014`.
10. **No graceful shutdown or health check.** F1 mentions startup/shutdown; Claude does not. These are low-cost fault-tolerance signals.
11. **Test isolation and parallelism are unspecified.** The plan says "real PostgreSQL", but not how to prevent parallel test files from truncating each other's data.
12. **The 20-requests/5-seats example is only exact for one ticket per request.** State the invariant, not a fixed success count, when quantities vary.
13. **"Force the booking insert to fail" has no mechanism.** Use a test-only trigger, or an injected failure at the transaction boundary, and assert the seat count is unchanged.
14. **"Started 1 second ago" can be flaky.** Use minutes/hours for normal cases; test the exact boundary with a deterministic approach.
15. **bcrypt fallback has a 72-byte limit.** Claude says "8 to 128 characters" and "bcrypt as a fallback" without noting that bcrypt truncates at 72 bytes. Enforce a byte limit or use Argon2id.
16. **No money caps or `BIGINT` handling.** Integer paise is right, but the maximum price, maximum seats, total bounds, and `node-postgres` int8-as-string behavior are unspecified.
17. **No pagination or list limit.** `GET /api/events` can return an unbounded list. Add a sane maximum.
18. **Coverage target is absent.** The PDF asks for high coverage; Claude's test plan does not mention measuring or reporting it.
19. **AI compliance is less detailed than F1.** Claude's checklist mentions trailers and `prompts/`, but F1's section is the one to keep.

---

## 6. Gaps both documents miss

These are the corrections I would make before writing a single test.

### 6.1 Time must be one clock, and it is not `now()`

`now()` is the transaction start timestamp. If a booking transaction waits on a row lock for two seconds, `now()` is two seconds stale. `clock_timestamp()` returns the actual wall clock at evaluation time. Use the database clock for eligibility checks:

```sql
starts_at > clock_timestamp()
```

Do not compare formatted local date strings, and do not trust the browser clock for authorization. The API returns ISO 8601 UTC timestamps; the UI formats them for display.

Boundary policy: an event is bookable and cancellable only while `starts_at > clock_timestamp()`. At or after the start instant, both operations return `409 EVENT_STARTED`.

Testing: use relative offsets (`starts_at = clock_timestamp() - interval '1 hour'`), not `sleep`. For the exact boundary, set `starts_at = clock_timestamp() - interval '1 millisecond'` and assert rejection; do not rely on a one-second race.

### 6.2 A failed conditional update needs a safe error classification

If you use the conditional `UPDATE ... WHERE available_seats >= $qty`, zero updated rows can mean four different things:

1. Event does not exist.
2. Event has started.
3. Not enough seats.
4. A concurrent transaction changed the row and the predicate no longer matches.

A follow-up `SELECT` classifies the first three, but the fourth can race with a concurrent cancellation that restores seats. In that case, returning "insufficient seats" may be misleading. Use a distinct `409 BOOKING_CONFLICT` with a message such as "Availability changed; please retry" when the follow-up select now shows enough seats. This is more honest than pretending the classification is exact.

This is also an argument for `SELECT ... FOR UPDATE`: you lock the row first, then check seats and start time on a stable row, and return precise errors without a second classification query.

### 6.3 The delete-versus-book race needs error mapping

`ON DELETE RESTRICT` is the right database rule, but the application must map the resulting `23503 foreign_key_violation`:

- Booking insert after the event was deleted: return `409 EVENT_UNAVAILABLE` or `404 EVENT_NOT_FOUND`, roll back, no booking.
- Event delete after a booking was inserted: return `409 EVENT_HAS_BOOKINGS`, keep the event.

Test both orders. The database guarantees consistency; the API must translate the error into a clear response instead of a generic 500.

### 6.4 Cancellation needs an explicit lock sequence

The only safe order is **event first, booking second**. To get the event ID safely:

```sql
-- 1. Read the owned booking without a lock. event_id is immutable.
SELECT event_id FROM bookings WHERE id = $1 AND user_id = $2;

-- 2. Lock the event first and check eligibility after the lock.
SELECT id, starts_at > clock_timestamp() AS not_started
FROM events WHERE id = $event_id FOR UPDATE;

-- 3. Conditionally transition the booking; this locks the booking.
UPDATE bookings
SET status = 'cancelled', cancelled_at = clock_timestamp()
WHERE id = $1 AND user_id = $2 AND status = 'confirmed'
RETURNING tickets;

-- 4. Restore seats exactly once.
UPDATE events
SET available_seats = available_seats + $tickets,
    updated_at = clock_timestamp()
WHERE id = $event_id;
```

If step 3 returns zero rows, the booking was already cancelled by a concurrent request. Return `409 BOOKING_ALREADY_CANCELLED` and do not restore seats. If two cancellations race, the second waits on the event lock, then sees `status <> 'confirmed'`. One restore only.

### 6.5 A transaction helper must set timeouts and use one client

Every multi-statement business operation needs the same pattern:

```ts
await withTransaction(async (client) => {
  await client.query("SET LOCAL lock_timeout = '5s'");
  await client.query("SET LOCAL statement_timeout = '10s'");
  // all queries use this client
});
```

`SET LOCAL` is scoped to the transaction. Do not let a repository open a second connection inside the same business operation; that silently breaks atomicity.

Map PostgreSQL errors centrally:

| SQLSTATE | Meaning | API response |
|---|---|---|
| `23505` | unique violation | `409` with the specific duplicate code |
| `23503` | foreign-key violation | `409` with the specific integrity code |
| `23514` | check violation | `400` or `409` with a validation code |
| `40P01` | deadlock detected | `409` or `503`, safe to retry |
| `40001` | serialization failure | `409` or `503`, safe to retry |
| `55P03` | lock not available | `409` or `503`, retry later |
| `57014` | statement timeout | `503`, retry later |
| connection failure | database unavailable | `503` |

Do not retry a booking blindly. A deadlock or serialization failure aborts before commit, so a retry is safe. A lost response after commit is not safe to retry without an idempotency key.

### 6.6 Idempotency is a documented gap, not an invented guarantee

The UI can disable the Book button, but a network retry, double click, or mobile reconnect can still create two bookings. The PDF does not require idempotency, so it is acceptable to ship without it if you say so. The production design is small:

- Client sends `Idempotency-Key: <uuid>`.
- `bookings` gets `idempotency_key uuid NULL`.
- Unique constraint on `(user_id, idempotency_key)` where the key is not null.
- On duplicate key, return the existing booking with `200` instead of creating a second one.
- Store the original response body if the endpoint is expensive to recompute.

If you do not implement it, add a README limitation: "A retried booking request can create a duplicate booking; production would use an idempotency key." Do not claim exactly-once behavior.

### 6.7 Test isolation must be designed, not discovered

Vitest runs test files in parallel by default. If every file truncates the same tables, integration tests will interfere. Choose one:

- **Simplest:** run integration tests serially (`fileParallelism: false` or a separate `vitest.integration.config.ts`) and truncate between tests.
- **Faster:** create a schema per worker (`test_${VITEST_WORKER_ID}`), set `search_path`, run migrations once per schema, and drop it afterward.

For concurrency tests, the pool must have enough connections. If you fire twenty requests but the pool maximum is ten, the test still exercises contention, but it is not twenty simultaneous transactions. Set the test pool maximum to at least the concurrency level, and assert invariants rather than fixed winners.

### 6.8 Money needs caps and int8 handling

Integer paise is correct. Also define:

- `ticket_price_minor`: `0 .. 100_000_000` (₹0 to ₹10,00,000).
- `tickets`: `1 .. 1_000_000`.
- `total_price_minor`: `0 .. 100_000_000_000_000` (₹0 to ₹1,00,00,00,000).
- Use `BIGINT` for totals; `node-postgres` returns `int8` as a string by default. Convert explicitly and reject values above `Number.MAX_SAFE_INTEGER`.
- Format in the UI without floating-point drift: integer division for rupees, remainder for paise.

### 6.9 Token storage is a decision, not a detail

| Storage | XSS | CSRF | Persistence | Verdict |
|---|---|---|---|---|
| In-memory | Token not readable after XSS only if XSS cannot call the API in-session; still exposed to injected script | Safe | Lost on refresh | Safest, least convenient |
| `sessionStorage` | Readable by XSS | Safe (header token) | Per tab | Pragmatic for this kata |
| `httpOnly` cookie | Not readable by XSS | Needs CSRF token / SameSite | Survives refresh | Best production default, more setup |

For this assessment, `sessionStorage` plus `Authorization: Bearer` is a defensible trade-off: simple, CSRF-safe, and easy to demo. Document the XSS caveat. In production, prefer an `httpOnly`, `Secure`, `SameSite=Lax` cookie with CSRF protection, or a short-lived access token in memory plus a refresh cookie.

### 6.10 Category should not be an over-constrained enum

The PDF says "category (e.g., concert, conference, sports, theatre)". Treat those as examples. Store normalized lowercase text, suggest the four common values in the UI, and use exact-match search. If you prefer an enum, add `other` and document it. Do not reject a reasonable category in a manual review.

### 6.11 Lists need a bound

`GET /api/events` and `/api/events/search` should accept `limit` (default 20 or 50, maximum 100) and `offset`, or at least apply a hard maximum. Return a deterministic order: `starts_at ASC, id ASC`. Unbounded lists are a trivial denial-of-service vector and a common review comment.

### 6.12 Coverage should be measured and reported

The PDF explicitly asks for high test coverage with meaningful cases. Aim for strong backend coverage of business rules (validation, booking, cancellation, authorization), publish the actual report, and explain any deliberately uncovered code (for example, process shutdown). Do not chase 100% on UI snapshots; do not claim coverage you have not run.

---

## 7. Recommended design: one decision per row

This is the version I would implement.

| Concern | Decision | Why | Rejected alternative |
|---|---|---|---|
| Backend | TypeScript + Express | Familiar, transparent HTTP layer, allowed by PDF | NestJS (boilerplate), FastAPI/Django/Rails (new stack) |
| Database | PostgreSQL 16 | Transactions, row locks, constraints, `timestamptz`, exact integers | MongoDB (cross-document invariants), SQLite (serialized writes) |
| DB access | `pg` + raw SQL + plain SQL migrations | Critical SQL visible; fastest to build and explain | Drizzle/Prisma (config and learning overhead; conditional SQL still raw) |
| Layout | `backend/` + `frontend/`, feature modules | Simple, independent dependencies, no workspace setup | npm workspaces (extra setup), microservices (overkill) |
| Auth | JWT HS256, 1 hour, `sub` only; role read from DB per request; Argon2id | Immediate demotion; stateless API; strong hashing | Role in token (stale), server sessions (extra store) |
| Token storage | `sessionStorage` + Bearer; clear on 401 | CSRF-safe, simple demo; XSS caveat documented | `localStorage` (persistent XSS), `httpOnly` cookie (CSRF setup) |
| Validation | Zod strict at the boundary + DB constraints | Clear field errors; database is final integrity guard | Manual checks (inconsistent) |
| Money | Integer paise, `BIGINT` totals, caps, exact UI formatting | No floating-point currency | `NUMERIC` + decimal library (more code), float (rounding) |
| Time | `timestamptz`, DB `clock_timestamp()`, ISO UTC API | One clock; no skew; testable with relative offsets | App clock (skew), `now()` (transaction-start staleness) |
| Booking concurrency | `SELECT ... FOR UPDATE` on the event, check seats/time, decrement, insert, commit | Explicit critical section; precise errors; matches event-first lock order | Conditional `UPDATE` (valid; needs classification and clock care), JS mutex, serializable |
| Cancellation | Lock event first, then conditional booking status update, restore seats once | Prevents double restore and deadlocks | Unlocked read-check-write, booking-first order |
| Add seats | Atomic increment with started check and overflow check | No lost updates | Read-modify-write |
| Event delete | `ON DELETE RESTRICT`; `409` if bookings exist | DB-enforced, preserves history, no archived state | Soft delete (extra state), cascade (history loss) |
| Event update | Full `PUT`; inventory not editable; reject `starts_at` change if confirmed bookings exist; price changes allowed with snapshot | Protects booking terms | Allow all date changes (ambiguous), archive |
| Search | Upcoming only; `ILIKE` with escaped `%`/`_`; exact category; inclusive ranges; `ORDER BY starts_at, id`; limit 50 | Simple, safe, deterministic | Full-text/trigram (overkill), unbounded list |
| Category | Normalized free text + suggested values | PDF says "e.g."; avoids over-constraint | Fixed enum that rejects "workshop" |
| Non-owned booking | `404` | Avoids ID enumeration | `403` (leaks existence) |
| Errors | `{ error: { code, message, details? } }`; 400/401/403/404/409/413/415/429/500/503 | Consistent, testable, no leaks | Ad-hoc messages |
| Rate limit | Minimal auth throttle, disabled or high-limit in tests | Cheap brute-force protection | None (gap), full gateway (overkill) |
| Headers | Helmet, no `x-powered-by`, 10 KB body limit, `no-store` on auth/booking | Cheap hardening | None |
| Fault tolerance | Transaction helper with `lock_timeout`, `statement_timeout`; SQLSTATE mapping; pool timeouts; graceful shutdown; health check | Prevents hangs and generic 500s | Infinite waits |
| Idempotency | Document limitation; optional key + unique constraint | Honest retry semantics | Claiming exactly-once without design |
| Tests | Vitest + Supertest + real Postgres; serial or schema-per-worker; separate connections for races; trigger-based rollback; RTL + MSW | Proves real behavior | Mocked DB, snapshot-only UI |
| CI | Minimal GitHub Actions: Postgres service, `npm ci`, migrate, test, build | Reproducibility evidence | None (weaker), Jenkins (overkill) |
| Local DB | PostgreSQL-only `docker-compose.yml` + `.env.example` | One-command reviewer setup | Manual install only |
| Coverage | Measure backend business rules; report actual numbers | PDF asks for high coverage | 100% target, ignore metric |
| Deployment | Optional after core; one service + managed Postgres | Brownie points | Vercel + separate API (CORS complexity) |

---

## 8. Data model

Use UUID primary keys, database enums for closed sets, and checks for invariants the database can enforce directly. `gen_random_uuid()` is built into PostgreSQL 13+.

```sql
CREATE TYPE user_role AS ENUM ('customer', 'admin');
CREATE TYPE booking_status AS ENUM ('confirmed', 'cancelled');

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  password_hash text NOT NULL,
  role          user_role NOT NULL DEFAULT 'customer',
  created_at    timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT users_email_normalized CHECK (email = lower(trim(email)))
);
CREATE UNIQUE INDEX users_email_unique ON users (email);

CREATE TABLE events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code          text NOT NULL,
  name                text NOT NULL,
  venue               text NOT NULL,
  category            text NOT NULL,
  starts_at           timestamptz NOT NULL,
  ticket_price_minor  bigint NOT NULL,
  available_seats     integer NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at          timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT events_code_normalized
    CHECK (event_code = upper(trim(event_code)) AND length(event_code) BETWEEN 1 AND 32),
  CONSTRAINT events_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT events_venue_not_blank CHECK (length(trim(venue)) > 0),
  CONSTRAINT events_category_not_blank CHECK (length(trim(category)) > 0),
  CONSTRAINT events_price_range CHECK (ticket_price_minor BETWEEN 0 AND 100000000),
  CONSTRAINT events_seats_range CHECK (available_seats BETWEEN 0 AND 1000000)
);
CREATE UNIQUE INDEX events_code_unique ON events (event_code);
CREATE INDEX events_starts_at_idx ON events (starts_at, id);

CREATE TABLE bookings (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_id           uuid NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  tickets            integer NOT NULL,
  total_price_minor  bigint NOT NULL,
  status             booking_status NOT NULL DEFAULT 'confirmed',
  booked_at          timestamptz NOT NULL DEFAULT clock_timestamp(),
  cancelled_at       timestamptz,
  CONSTRAINT bookings_tickets_range CHECK (tickets BETWEEN 1 AND 1000000),
  CONSTRAINT bookings_total_range
    CHECK (total_price_minor BETWEEN 0 AND 100000000000000),
  CONSTRAINT bookings_cancelled_at_consistent
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE INDEX bookings_user_idx ON bookings (user_id, booked_at DESC);
CREATE INDEX bookings_event_idx ON bookings (event_id);

-- Optional idempotency support:
-- ALTER TABLE bookings ADD COLUMN idempotency_key uuid;
-- CREATE UNIQUE INDEX bookings_user_idempotency_unique
--   ON bookings (user_id, idempotency_key)
--   WHERE idempotency_key IS NOT NULL;
```

Notes:

- `users.email` and `events.event_code` are stored normalized, so a normal unique index is sufficient. Normalize in the application and also in the database check.
- `bookings.total_price_minor` is immutable after insert. Price changes update `events.ticket_price_minor`, never existing bookings.
- `ON DELETE RESTRICT` on both foreign keys preserves booking history. There is no user-delete endpoint, but the rule is still correct.
- Do not add a `capacity` column unless you define what it means. The PDF asks for available seats and "add seats"; `available_seats` is enough.
- Do not store event name/venue in the booking unless you want historical snapshots. The PDF requires user, event, tickets, total, timestamp, and status. The foreign key plus `RESTRICT` preserves the event record. If you want the booking history to show the event as it was at booking time, add `event_name_snapshot`, `venue_snapshot`, `starts_at_snapshot`; that is optional and must be tested. For this deadline, use current event details and document it.

---

## 9. Critical algorithms

All business operations run at PostgreSQL's default `READ COMMITTED` isolation. That is sufficient because the invariant is protected by a row lock or an atomic conditional update. Serializable isolation is unnecessary and would add retry complexity.

### 9.1 Booking

Recommended sequence: lock the event row, check eligibility on the locked row, decrement, insert, commit.

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10s';

-- 1. Lock the event row. The row cannot change until this transaction ends.
SELECT id,
       ticket_price_minor,
       available_seats,
       starts_at > clock_timestamp() AS not_started
FROM events
WHERE id = $1
FOR UPDATE;

-- If no row: ROLLBACK; 404 EVENT_NOT_FOUND
-- If not_started = false: ROLLBACK; 409 EVENT_STARTED
-- If available_seats < $2: ROLLBACK; 409 INSUFFICIENT_SEATS

-- 2. Decrement on the locked row.
UPDATE events
SET available_seats = available_seats - $2,
    updated_at = clock_timestamp()
WHERE id = $1;

-- 3. Persist the booking using the price read under the lock.
INSERT INTO bookings (user_id, event_id, tickets, total_price_minor, status)
VALUES ($3, $1, $2, $4 * $2, 'confirmed')
RETURNING id, user_id, event_id, tickets, total_price_minor, status, booked_at;

COMMIT;
```

Why `SELECT ... FOR UPDATE`: it makes the critical section explicit, lets you check seats and start time on a stable row, and returns a precise error. The row lock is held from the select until commit. The subsequent `UPDATE` does not need another `FOR UPDATE`.

**Valid alternative: conditional update.** If you prefer one statement:

```sql
UPDATE events
SET available_seats = available_seats - $2,
    updated_at = clock_timestamp()
WHERE id = $1
  AND available_seats >= $2
  AND starts_at > clock_timestamp()
RETURNING ticket_price_minor,
          starts_at > clock_timestamp() AS still_future;
```

If a row is returned, insert the booking in the same transaction. If `still_future` is false, roll back and return `409 EVENT_STARTED`; this is a belt-and-suspenders check for the volatile-clock evaluation under a lock wait. If no row is returned, run a follow-up `SELECT` to classify `404`, `EVENT_STARTED`, `INSUFFICIENT_SEATS`, or `BOOKING_CONFLICT` and roll back. The follow-up select can race with a concurrent seat restoration, so `BOOKING_CONFLICT` is the honest fallback.

Do not use a JavaScript mutex, an in-memory lock, or a read-check-write without a row lock. A JS mutex protects one process only; a second instance breaks it.

### 9.2 Cancellation

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10s';

-- 1. Read the owned booking without a lock. event_id is immutable.
SELECT event_id
FROM bookings
WHERE id = $1 AND user_id = $2;

-- If no row: ROLLBACK; 404 BOOKING_NOT_FOUND

-- 2. Lock the event first. This is the global lock order.
SELECT id, starts_at > clock_timestamp() AS not_started
FROM events
WHERE id = $event_id
FOR UPDATE;

-- If not_started = false: ROLLBACK; 409 EVENT_STARTED

-- 3. Conditional status transition. This locks the booking row.
UPDATE bookings
SET status = 'cancelled',
    cancelled_at = clock_timestamp()
WHERE id = $1
  AND user_id = $2
  AND status = 'confirmed'
RETURNING tickets;

-- If no row: ROLLBACK; 409 BOOKING_ALREADY_CANCELLED

-- 4. Restore exactly the booked quantity, once.
UPDATE events
SET available_seats = available_seats + $tickets,
    updated_at = clock_timestamp()
WHERE id = $event_id;

COMMIT;
```

Lock order is **event, then booking** for every operation that touches both. Booking creation and add-seats lock only the event. Event update/delete lock the event. Cancellation locks the event first, then the booking. This consistent order prevents the classic deadlock where one transaction holds the booking and waits for the event while another holds the event and waits for the booking.

If two cancellations race, the second waits on the event lock, then its conditional update returns zero rows. It returns `409` and does not restore seats. If a cancellation races with a booking, both serialize on the event row; the final seat count is correct.

### 9.3 Add seats

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10s';

UPDATE events
SET available_seats = available_seats + $2,
    updated_at = clock_timestamp()
WHERE id = $1
  AND starts_at > clock_timestamp()
  AND available_seats + $2 <= 1000000
RETURNING available_seats;

-- If no row: SELECT the event to classify:
--   missing -> 404
--   started -> 409 EVENT_STARTED
--   overflow -> 400 SEAT_LIMIT_EXCEEDED

COMMIT;
```

The atomic increment avoids lost updates when a booking and an add-seats request run concurrently. Both serialize on the event row; the final count is `initial + added - booked`.

### 9.4 Event deletion

```sql
DELETE FROM events
WHERE id = $1;
```

The `bookings.event_id` foreign key is `ON DELETE RESTRICT`. If any booking exists, including a cancelled one, PostgreSQL raises `23503`; map it to `409 EVENT_HAS_BOOKINGS`. If the event has no bookings, the delete succeeds with `204`.

Race behavior: a concurrent booking either commits before the delete (delete fails with `409`) or after the delete (booking's event lookup finds no row and returns `404`/`409`). There is no state where a booking references a deleted event. Test both orders.

### 9.5 Event update

Use a full `PUT` with all editable fields. Inventory is not editable here; `/add-seats` is the only inventory mutation.

Recommended policy:

- Reject the update if the event has already started.
- Reject a `starts_at` change if any **confirmed** booking exists. A start-time change alters cancellation eligibility and the terms under which the booking was made.
- Allow name, venue, category, price, and event-code changes, subject to unique-code validation. Price changes do not affect existing booking totals.
- Allow a `starts_at` change only when there are no confirmed bookings.
- Do not allow `available_seats` in the request body; reject unknown fields.

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10s';

-- Lock the event first.
SELECT id, starts_at
FROM events
WHERE id = $1
FOR UPDATE;

-- If the current event has started: ROLLBACK; 409 EVENT_STARTED
-- If starts_at is changing, check confirmed bookings on the locked event:
SELECT EXISTS (
  SELECT 1 FROM bookings
  WHERE event_id = $1 AND status = 'confirmed'
) AS has_confirmed;

-- If has_confirmed and $new_starts_at <> current starts_at: ROLLBACK; 409 EVENT_HAS_CONFIRMED_BOOKINGS

UPDATE events
SET event_code = $2,
    name = $3,
    venue = $4,
    category = $5,
    starts_at = $6,
    ticket_price_minor = $7,
    updated_at = clock_timestamp()
WHERE id = $1
  AND starts_at > clock_timestamp()
  AND $6 > clock_timestamp()
RETURNING ...;

COMMIT;
```

The unique index on `event_code` is the final guard against a concurrent duplicate. Do not check-then-insert; let the constraint catch it and map `23505`.

### 9.6 Authorization checks

- Every protected route verifies the JWT signature, algorithm, and expiry.
- The token contains `sub` (user ID), not `role`.
- Load the user from the database on each request; a deleted user returns `401`, and a demoted admin loses access immediately.
- Admin routes require `role = 'admin'` from the database row.
- Booking and cancellation queries include `user_id = req.user.id`. A non-owned booking returns `404`.
- Admin bootstrap is a documented script that reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the environment and upserts the user with `role = 'admin'`. Never accept a client-supplied role at registration.

---

## 10. Security model

### 10.1 Authentication

- Hash passwords with Argon2id (OWASP-style parameters: ~19 MiB memory, 2 iterations, 1 parallelism) using a maintained library with prebuilt binaries. If you use bcrypt as a fallback, remember it truncates at 72 bytes; enforce a byte limit or pre-hash with SHA-256. Never store or log plaintext.
- Registration accepts email and password only. Normalize email with `lower(trim(email))`. Reject unknown fields, including `role`.
- Login returns the same `401` message for unknown email and wrong password. To reduce timing-based account enumeration, verify the supplied password against a dummy hash when the user does not exist, then return the generic error.
- JWT: HS256, secret at least 32 random bytes, `sub` = user ID, `iat`, `exp` (1 hour), optional `iss`/`aud`. Verify with an explicit algorithm allowlist. Never put `role` in the token.
- The server refuses to start if `JWT_SECRET` is missing or too short.
- A token for a deleted user returns `401`. A demoted admin loses access on the next request because the role comes from the database.
- Return `401` for missing/malformed/expired tokens, `403` for authenticated users who lack permission.

### 10.2 Authorization

- Enforce admin access on the server for every admin endpoint. Hiding UI controls is not authorization.
- Booking and cancellation are scoped to `req.user.id`. Non-owned bookings return `404` to avoid ID enumeration.
- Do not allow mass assignment. Zod schemas are strict and define exactly the accepted fields.
- Seed the admin through a documented, idempotent script using environment variables. Do not hardcode credentials or commit them.

### 10.3 Input and output

- Zod strict schemas at every boundary: body, query, params. Reject unknown fields, wrong types, arrays where scalars are expected, `NaN`, `Infinity`, negative values, and decimals for integer fields.
- Limit request bodies to 10 KB. Reject unsupported content types with `415`.
- Parameterize every SQL query. Never interpolate user input.
- Escape `%`, `_`, and `\` before using `ILIKE`, or use `position(lower($1) in lower(name)) > 0` to avoid wildcard semantics.
- React escapes text by default. Do not use `dangerouslySetInnerHTML`. Add `helmet()` and disable `x-powered-by`.
- Return `Cache-Control: no-store` on auth and booking responses.
- Errors use one envelope: `{ "error": { "code", "message", "details"?: ... } }`. Never return stack traces, SQL, or internal paths. Log the internal error with a request ID.

### 10.4 Transport and deployment

- Same origin: Vite proxies `/api` in development; Express serves the built SPA in production with a fallback route for client-side routing. No CORS configuration is needed.
- HTTPS in any deployment. If separate origins are unavoidable, use an explicit allowlist, not `*`.
- Use a database user with only the privileges the app needs; do not run as a superuser.
- Keep secrets in environment variables. Provide `.env.example` with placeholders and no real values. Add `.env` to `.gitignore`.

### 10.5 Rate limiting

A minimal `express-rate-limit` on `/api/auth/login` and `/api/auth/register` (for example, 10 requests per minute per IP) is cheap and demonstrates security awareness. In tests, disable it or set a high limit. Document that the in-memory store is per instance; production would use a shared store or an edge gateway.

---

## 11. Fault tolerance and scalability

### 11.1 Fault tolerance

| Concern | Implementation |
|---|---|
| Atomicity | One transaction per business operation; same client for every query; rollback on any failure. |
| Lock waits | `SET LOCAL lock_timeout = '5s'` inside each transaction. |
| Query hangs | `SET LOCAL statement_timeout = '10s'`. |
| Idle transactions | `idle_in_transaction_session_timeout` at the database or pool level. |
| Connection exhaustion | `pg.Pool` with `max`, `connectionTimeoutMillis`, `idleTimeoutMillis`; return a `503` instead of hanging. |
| Deadlocks | Consistent event-first lock order; map `40P01` to `409`/`503`; bounded retry with jitter. |
| Serialization failures | Not expected at `READ COMMITTED`; if introduced, map `40001` and retry. |
| Statement timeout | Map `57014` to `503` with a retry-after hint. |
| Database unavailable | Map connection errors to `503`, not `500`. |
| Lost response after commit | Idempotency key is the correct fix; otherwise document the duplicate-booking risk. |
| Process shutdown | Stop accepting new connections, drain in-flight requests, close the pool, exit with a timeout. |
| Health | `GET /health` returns `200` with a `SELECT 1` check, or `503` if the database is unavailable. |
| Observability | Structured request logs with request ID, method, path, status, duration; never log passwords, tokens, or bodies. |

A request timeout alone is not enough. Without a database `lock_timeout`, a transaction can wait indefinitely behind a stuck lock and consume a pool connection. The timeout is what turns an outage into a clean `503`.

### 11.2 Scalability

The API is stateless (JWT, no server session), so it scales horizontally behind a load balancer. The database is the consistency boundary.

- **Correct by design:** row-level locks serialize bookings per event. Two hot events do not block each other.
- **Hot-event throughput:** a single event's inventory is inherently serialized. At real scale, add a waiting room or queue, reservation holds during checkout, and possibly sharded counters. None are needed for this kata; say so rather than pretending row locks scale to a stadium sale.
- **Reads:** event listing and search can use a read replica. Booking, cancellation, and add-seats must go to the primary.
- **Caching:** cache event details with a short TTL and invalidate on update. Never cache mutable inventory as authoritative.
- **Connection pooling:** use PgBouncer or a managed pool at scale. Size the pool to the database, not to the number of API instances.
- **Pagination:** bound every list. Add indexes on `events(starts_at, id)`, `bookings(user_id, booked_at)`, and `bookings(event_id)`.
- **Search:** `ILIKE '%term%'` cannot use a B-tree index. For a small dataset it is fine. At scale, use `pg_trgm` with a GIN index or a search service, but only after measuring.
- **Rate limiting and idempotency:** move to the edge/gateway and a shared store at scale.
- **Frontend:** serve static assets from a CDN; the SPA is cacheable, API responses are not.

---

## 12. Test strategy

### 12.1 Layers

| Layer | Tool | What it proves |
|---|---|---|
| Unit | Vitest | Pure validation, money conversion, date policy, error mapping. No database. |
| Integration | Vitest + Supertest + real PostgreSQL | Routes, auth, constraints, transactions, SQL behavior. |
| Concurrency | Vitest + separate `pg` connections / pool | Row locks, no overselling, no double restore, no lost seats. |
| Frontend behavior | Vitest + React Testing Library + MSW | Forms, loading/empty/error states, disabled controls, admin visibility. |
| Optional E2E | Playwright | One customer journey and one admin journey. Only if time permits. |

### 12.2 Must-have integration cases

**Auth**
- Register valid, duplicate email (case/whitespace), invalid email, short/long password, unknown field `role`.
- Login valid, wrong password, unknown email (same message), missing/malformed/expired token, token for deleted user.
- Customer denied every admin endpoint; admin allowed; demoted admin denied on next request.

**Events**
- Create valid, duplicate code on create and update, concurrent duplicate code, past start, negative price, invalid category, missing fields, unknown fields.
- Update full PUT, started event rejected, `starts_at` change with confirmed bookings rejected, price change allowed, inventory field rejected.
- Delete with no bookings (`204`), with confirmed booking (`409`), with cancelled booking (`409`), delete-versus-book race.

**Search/listing**
- Upcoming only, sold-out visible, name/venue partial case-insensitive, `%` and `_` treated literally, category exact, date range inclusive, price range inclusive, reversed range `400`, no matches `[]`, deterministic order, limit cap.

**Booking**
- One ticket, exact remaining seats, one over, zero/negative/decimal/string/missing/array tickets, sold out, unknown event, past event, exact-start event.
- Stored price snapshot, price change after booking does not alter total, failed insert rolls back seats.
- Concurrent booking: invariant `available_seats + confirmed_tickets = initial`; no negative seats; successful responses match persisted bookings.

**Cancellation**
- Owner success restores exactly once; non-owner `404`; admin non-owner `404`; unknown booking `404`; past event `409`; repeated `409`; concurrent cancellation restores once; cancellation-versus-add-seats final count correct.

**Add seats**
- Positive success; zero/negative/decimal rejected; started event rejected; overflow rejected; concurrent add-seats and booking no lost updates.

**Frontend**
- Login/register validation and server errors; events loading/empty/error; search and filters; Book disabled when sold out/started; booking modal quantity and total; conflict message and refresh; My Bookings status and cancel eligibility; admin screens hidden from customers; responsive layout; keyboard and labels.

### 12.3 Concurrency test pattern

```ts
const initialSeats = 5;
const requests = Array.from({ length: 20 }, (_, i) =>
  request(app).post(`/api/events/${eventId}/book`)
    .set('Authorization', `Bearer ${tokens[i % tokens.length]}`)
    .send({ tickets: 1 })
);
const results = await Promise.allSettled(requests);
const successes = results.filter(r => r.status === 'fulfilled' && r.value.status === 201);
const failures = results.filter(r => r.status === 'fulfilled' && r.value.status === 409);

expect(successes).toHaveLength(5);
expect(failures).toHaveLength(15);
expect(await seatsLeft(eventId)).toBe(0);
```

For varied quantities, assert invariants rather than a fixed success count:

```ts
expect(finalSeats).toBeGreaterThanOrEqual(0);
expect(finalSeats + confirmedTickets).toBe(initialSeats);
expect(confirmedTickets).toBe(sumOfSuccessfulTicketCounts);
```

Repeat each race several times in local runs. In CI, keep the number moderate to avoid flakiness.

### 12.4 Rollback test

Use a test-only trigger to force the booking insert to fail after the seat decrement:

```sql
CREATE OR REPLACE FUNCTION fail_booking_insert() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'forced booking insert failure';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER fail_booking
BEFORE INSERT ON bookings
FOR EACH ROW
WHEN (NEW.event_id = '...')
EXECUTE FUNCTION fail_booking_insert();
```

Call the booking endpoint, expect a `500`, then assert `available_seats` is unchanged and no booking exists. Drop the trigger. This proves the transaction rollback, not a mocked repository.

### 12.5 Test isolation

- Run integration tests serially, or create a schema per Vitest worker and set `search_path`.
- Truncate tables between tests in a deterministic order, or use `TRUNCATE ... RESTART IDENTITY CASCADE`.
- Use a separate test database. Never point tests at development data.
- Set the test pool maximum at least as high as the concurrency level.
- Disable rate limiting or raise the limit in tests.

### 12.6 Coverage

Measure backend coverage with `vitest run --coverage`. Aim for high coverage of services, validation, authorization, and transaction paths. Report the actual number in `docs/test-report.md`. Do not claim 100% or write meaningless tests to inflate it.

---

## 13. Delivery plan and risk control

### 13.1 Two-day plan

**Day 0 (today): freeze decisions**
- Write the one-page decision log and API contract.
- Scaffold backend/frontend, strict TypeScript, Vitest, migrations, `.env.example`, PostgreSQL compose.
- Export the design AI conversations into `prompts/` now; do not wait until the end.

**Day 1: backend**
- Morning: auth TDD (register, login, token, RBAC).
- Midday: events CRUD, constraints, search, admin rules.
- Afternoon: booking, cancellation, add-seats, concurrency tests, rollback test.
- Evening: error mapping, timeouts, graceful shutdown, API examples.

**Day 2: frontend and submission**
- Morning: login/register, events dashboard, search, booking, My Bookings.
- Midday: admin screens, loading/empty/error states, responsive polish.
- Afternoon: full test run, coverage, test report, screenshots, README, `prompts/`, commit trailers, `git bundle verify`.
- Protect the last two hours. Do not start deployment or Playwright in that window.

### 13.2 Cut list, in order

Cut these before cutting core correctness or TDD evidence:

1. Deployment.
2. Playwright E2E.
3. Refresh tokens.
4. Soft delete/archival.
5. Full observability stack.
6. Pagination beyond a simple limit.
7. Idempotency implementation (document the limitation instead).
8. Rate limiting (include only if it does not destabilize tests).

Never cut: concurrency tests, rollback test, authorization tests, real PostgreSQL integration tests, TDD commit history, AI history export, README, screenshots, test report.

### 13.3 Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---:|---:|---|
| Frontend consumes too much time | High | High | Backend and tests first; simple, reusable UI components; no design system. |
| Concurrency tests are flaky | Medium | High | Serial integration tests; invariants; relative times; separate connections; repeat locally. |
| AI history is incomplete | Medium | High | Export every session now; include the design conversation; redact only secrets. |
| TDD history looks fabricated | Medium | High | Commit real RED/GREEN/REFACTOR; run the test before committing; do not rewrite history. |
| Toolchain setup eats a day | Medium | High | Raw `pg`, plain SQL migrations, two folders, no workspaces, prebuilt Argon2. |
| Argon2 native build fails | Low | Medium | Use a prebuilt package or bcrypt with a byte limit. |
| Reviewers cannot run the project | Medium | Medium | PostgreSQL compose, `.env.example`, migration script, README commands, seed script. |
| CI distracts from core | Medium | Low | Minimal workflow; only after tests pass locally. |

---

## 14. Interview answers to prepare

| Question | Strong answer |
|---|---|
| Why not read seats, check, then write? | Two requests can read the same count. The check and the write must be one atomic database operation, or the row must be locked. |
| Why `SELECT ... FOR UPDATE` instead of a conditional `UPDATE`? | Both are correct. I chose `FOR UPDATE` because it makes the critical section explicit, lets me check seats and start time on a stable row, and returns precise errors. The conditional update is a valid alternative; it needs a follow-up classification query and care with `clock_timestamp()` under lock waits. |
| Why `clock_timestamp()` and not `now()`? | `now()` is the transaction start time. After a lock wait it can be stale. `clock_timestamp()` is the actual time at evaluation. |
| Why one transaction? | The seat decrement and the booking insert must commit or roll back together. |
| Why lock the event first? | Every operation that touches both rows uses the same order, which prevents deadlocks. |
| Why not a JS mutex? | It protects one process. A second instance or a restart breaks it. The database is the shared source of truth. |
| Why not serializable isolation? | The invariant is a single-row conditional update or row lock. Serializable adds retry complexity without improving this case. |
| What if the booking insert fails after the decrement? | The transaction rolls back; the seat count is unchanged. I test this with a trigger that forces the insert to fail. |
| What if the response is lost after commit? | The client may retry and create a duplicate. Production uses an idempotency key with a unique constraint. I documented this limitation rather than claiming exactly-once. |
| Why not microservices? | Booking needs one consistent view of seats and bookings. Splitting it adds distributed transactions and operational cost with no benefit at this size. |
| How would this scale? | Stateless API horizontally; primary for writes; read replicas for browse; queue/waiting room and reservation holds for hot events; PgBouncer; cache event details, never inventory; edge rate limiting. |
| Why PostgreSQL over MongoDB? | Relational constraints, foreign keys, transactions, and row locks fit the inventory/history invariants. MongoDB can work, but cross-document invariants need more care. |
| Why test with a real database? | Mocks cannot prove constraints, row locks, isolation, or rollback. The risk is in the database behavior. |
| Why raw SQL over an ORM? | The critical logic is a few statements. Raw SQL makes the lock, predicate, and transaction boundary visible and explainable. |
| Why `ON DELETE RESTRICT`? | It preserves booking history and is enforced by the database even under a race. Soft delete adds a state every query must handle. |
| Why is the role read from the database? | A token with a role stays privileged until expiry. A database lookup makes demotion immediate. |
| Where is the JWT stored? | `sessionStorage` for this kata, sent as a Bearer header. It is CSRF-safe but XSS-readable; production would prefer an `httpOnly` cookie with CSRF protection or a short-lived in-memory token. |
| How do you prevent SQL injection? | Parameterized queries, strict input validation, no string interpolation. `ILIKE` wildcards are escaped separately. |
| How do you prevent account enumeration? | Same login error for unknown email and wrong password, plus a dummy hash verification to equalize timing. |
| What did AI get wrong? | Give a real example: an over-broad design, an invented rule, a missing timeout, or a test that did not actually prove concurrency. Explain how you verified and corrected it. |

---

## 15. Concrete edits to each document

### 15.1 Edit `F1_ENGINEERING_DESIGN.md`

1. Replace the "alternatives" tables with a one-page decision log. Keep the rationale in a short appendix.
2. Delete or defer: soft delete/archival, observability stack, deployment, npm workspaces, Drizzle proof-of-concept, refresh-token discussion, search-index caveats.
3. Replace the cancellation section with the exact event-first lock sequence.
4. Make the time decision explicit: `clock_timestamp()`, at-or-after-start is rejected, relative-offset tests.
5. Replace the deletion policy with `ON DELETE RESTRICT` and a `409`.
6. Add the start-time-change policy for events with confirmed bookings.
7. Add idempotency as a documented limitation and optional design.
8. Add `lock_timeout`, `statement_timeout`, SQLSTATE mapping, pool timeouts, graceful shutdown, and health check.
9. Add test isolation and parallelism guidance.
10. Add money caps and `BIGINT`/int8 handling.
11. Pick a token storage option and document XSS/CSRF.
12. State a coverage target and reporting plan.
13. Keep the assessment-compliance section exactly as it is; it is the best part.

### 15.2 Edit `ClaudeDESIGN_REVIEW.md`

1. Keep the one-decision-per-question format.
2. Add a PostgreSQL-only `docker-compose.yml` and a minimal CI workflow back, marked as "after core."
3. Replace the fixed category list with normalized free text plus suggested values, or add `other`.
4. Replace "an event that has started cannot be edited" with the narrower policy: no edits after start; no `starts_at` change with confirmed bookings; inventory only through `/add-seats`.
5. Add an admin view of past events, or document the blind spot.
6. Add token-storage and XSS/CSRF trade-offs.
7. Add a minimal auth rate limit or document the gap.
8. Add `lock_timeout`, `statement_timeout`, SQLSTATE mapping, graceful shutdown, and health check.
9. Add test isolation/parallelism and the trigger-based rollback mechanism.
10. Clarify that the 20-requests/5-seats count assumes one ticket per request.
11. Add money caps and `BIGINT` handling; mention the bcrypt 72-byte limit.
12. Add a list limit/pagination cap.
13. Add a coverage target and report.
14. Keep the two-day plan and the "protect the last two hours" instruction.

### 15.3 Merge rule

If the two documents disagree, use this order:

1. The PDF requirement.
2. Correctness and data integrity.
3. Ability to explain it in an interview.
4. Speed of delivery.
5. Production realism.

This order resolves most disputes. For example, soft delete is more production-real, but it loses on correctness clarity and delivery speed for this deadline; `RESTRICT` wins. A fixed category enum is cleaner, but it risks rejecting a valid PDF input; normalized text wins. CI and Docker are production-real and cheap; keep them after core.

---

## 16. Final submission checklist additions

Add these to both checklists:

- [ ] One-page decision log committed under `docs/decisions.md`.
- [ ] API examples for all 11 endpoints under `docs/api.md`.
- [ ] `lock_timeout` and `statement_timeout` in the transaction helper.
- [ ] SQLSTATE-to-HTTP mapping tested for duplicate, FK, and timeout cases.
- [ ] Graceful shutdown and `/health` implemented.
- [ ] Test database isolation strategy documented and working.
- [ ] Concurrency invariants asserted, not just status codes.
- [ ] Rollback test forces a real insert failure.
- [ ] Money caps and `BIGINT` conversion tested.
- [ ] Token storage decision documented with XSS/CSRF trade-off.
- [ ] Rate limiting implemented or explicitly listed as a limitation.
- [ ] Event update and delete policies tested, including races.
- [ ] `prompts/` contains every AI session, raw, including the design conversation.
- [ ] Every AI-assisted commit has the required co-author trailer with two blank lines before it.
- [ ] README **My AI Usage** names the tools, describes actual usage, and reflects on what AI got wrong.
- [ ] Test report and coverage report contain real output, not invented numbers.
- [ ] Screenshots include customer and admin flows.
- [ ] `git bundle verify` passes if submitting a bundle.
- [ ] No `.env`, secrets, `node_modules`, or personal paths in the repository.

---

## 17. Bottom line

F1 answers "what could a good system look like?" Claude answers "what should we build by Sunday?" The assessment rewards the second question, but it also rewards the evidence F1 insists on: real database tests, concurrency proof, TDD history, AI transparency, and honest limitations.

Build the Claude-shaped plan with the F1-shaped evidence, and fix the six things both documents leave unresolved:

1. Use the database clock, not `now()`.
2. Make the cancellation lock order explicit: event first, booking second.
3. Add transaction timeouts and SQLSTATE mapping.
4. Design test isolation before writing integration tests.
5. Document idempotency instead of implying exactly-once behavior.
6. Pick one token-storage trade-off and defend it.

That is the design I would sign off on for this deadline.



