# Event Ticket Booking System: Design Review and Recommendations

**Purpose:** A simple explanation of the design decisions for the Incubyte TDD kata, with the reason for each choice and the alternative we did not pick.

**Deadline:** 13 December 2026, 10 PM (confirm with the official notice).

---

## 1. Overall verdict

The original engineering design is solid. It finds the main risk (two people booking the last seats at the same time) and uses the right fix (a conditional update inside a transaction).

However, it has three problems:

1. **Too many open options.** It often lists two or three choices and leaves the decision for later. With two days left, we need one choice per question.
2. **Extra scope.** It adds features the assessment does not ask for, such as archival, rate limiting, Docker, and deployment.
3. **Some rules are unclear.** For example, how "has the event started?" is checked, and what happens when an event is deleted during a booking.

The plan below keeps the strong parts and makes each decision clear.

---

## 2. What we keep

| Decision | Why | Alternative we did not pick |
|---|---|---|
| Use a conditional update inside a transaction to book seats | It checks and reduces seats in one step, so two requests cannot both take the last seat. | Read the seats, check them in code, then write. This is unsafe when requests run at the same time. |
| Use PostgreSQL | It has real constraints, transactions, and row locks. Money and integers are exact. | MongoDB (needs more care for multi-record rules), SQLite (writes are serialized, weaker for showing concurrency). |
| One backend, one database (modular monolith) | Simple to run, test, and explain. Booking changes several records together, which is easy in one database. | Microservices. Too much work for this scope, and they make transactions across services hard. |
| One React single-page app | Required by the assessment. | Next.js (adds a server model we do not need). |
| Tests against a real PostgreSQL database | Mocks cannot prove that constraints or locks work. | Mocking the database. Fast, but it does not test the real risk. |

---

## 3. What we change

### 3.1 Database access

- **Use:** Raw SQL with `node-postgres` and plain SQL migration files.
- **Why:** The booking logic is only a few SQL statements. Writing them directly makes the locking easy to see and explain in an interview.
- **Alternative:** Drizzle or Prisma. They are good tools, but learning and testing them takes time, and complex conditional updates often need raw SQL anyway.

### 3.2 Project layout

- **Use:** Two folders, `backend/` and `frontend/`, each with its own dependencies.
- **Why:** Simple to understand and run. No shared-package setup is needed.
- **Alternative:** An npm workspace monorepo. Useful for larger projects, but adds setup with no real benefit here.

### 3.3 Event deletion

- **Use:** Refuse to delete an event if any booking exists (including cancelled ones). Otherwise, delete it.
- **Why:** The assessment only says "Delete an event." Archiving adds a new state that every query must handle. A database rule (foreign key with RESTRICT) enforces this safely, even when a booking and a delete happen at the same time.
- **Alternative:** Soft delete or archive. More complete for real businesses, but more work and more ways to get it wrong.

### 3.4 "Has the event started?" checks

- **Use:** The database clock (`clock_timestamp()`), read at the moment of the check, inside the same statement as the update.
- **Why:** One clock for all checks avoids mismatches. Reading the time at the start of a transaction can be out of date after a wait for a lock.
- **Alternative:** The server's clock. It can differ from the database clock and makes tests harder to control.

### 3.5 Lock order

- **Use:** Every operation that changes seats or bookings locks the **event row first**, then changes bookings.
- **Why:** When every operation takes locks in the same order, they cannot deadlock (wait for each other forever).
- **Alternative:** No fixed order. This leads to rare, hard-to-reproduce deadlock errors.

### 3.6 Money

- **Use:** Store all money as whole paise (integers), in the database, the API, and the logic. Show rupees only in the UI.
- **Why:** Decimal and floating-point numbers can round incorrectly. Integers are exact.
- **Alternative:** A decimal column with a decimal library. Also correct, but needs more conversion code.

### 3.7 Roles (admin or customer)

- **Use:** The token stores only the user ID and expiry. The server reads the role from the database on every request.
- **Why:** If an admin is demoted, the change applies immediately. A role stored in the token would stay valid until the token expires.
- **Alternative:** Put the role in the token. Fewer database reads, but a demoted admin keeps access until the token expires.

### 3.8 Serving the frontend

- **Use:** One origin. In development, Vite proxies `/api` to the backend. In production, Express serves the built frontend.
- **Why:** No CORS setup, fewer security settings, and simpler to test.
- **Alternative:** Separate origins with CORS. Common in real systems, but more configuration for no benefit here.

### 3.9 Registration

- **Use:** Email and password only.
- **Why:** The assessment asks for nothing more. Extra fields add validation and testing work.
- **Alternative:** Name, phone, and other profile fields. Not required.

---

## 4. What we remove (for this submission)

| Item | Why we remove it |
|---|---|
| Rate limiting and login throttling | Not in the assessment. Belongs at a gateway in real systems. |
| Docker Compose | Helpful, but not required. A local PostgreSQL install is enough. |
| Playwright end-to-end tests | Optional. Time is better spent on the concurrency tests. |
| Observability (metrics, tracing) | Not needed for a kata. Basic error logs are enough. |
| Deployment | Optional bonus. Only after everything required works. |
| Refresh tokens | Not required. Short-lived tokens are enough. |
| Caching | Stale data would add correctness problems. |

We still keep a limit on request body size, because it costs one line and prevents abuse.

---

## 5. Rules to implement (edge cases)

### 5.1 Booking

- Tickets must be a whole number, at least 1, and a JSON number (not `"2"`).
- Tickets must not exceed the seats left.
- Event must exist (404 if not) and must not have started (409).
- Booking reduces seats and creates the booking in one transaction. If either fails, both are undone.
- Stored total = ticket price × tickets, calculated on the server.
- A later price change does not change old bookings.

### 5.2 Cancellation

- Only the booking's owner can cancel. For other users, return 404, so booking IDs cannot be guessed. (Returning 403 is also acceptable. Pick one and document it.)
- Admins get no special cancel rights, because the assessment does not give them any.
- Can only cancel before the event starts.
- Cancelling twice returns 409 and does not add seats again.
- Seats are added back exactly once.

### 5.3 Events (admin)

- Event codes must be unique. Compare them after trimming and converting to uppercase.
- Create and update: a duplicate code returns 409. Let the database unique rule catch it (checking first and then inserting can race).
- Past start times are rejected.
- Seats cannot be changed through the update endpoint. Use add-seats instead.
- Unknown fields in the request are rejected (strict input).
- An event that has started cannot be edited.

### 5.4 Add seats (admin)

- Only positive whole numbers.
- Cannot add to an event that has started.
- Concurrent add-seats and bookings must not lose any seats.

### 5.5 Search and listing

- Upcoming list: events not yet started, sorted by start time, then ID (so the order is always the same).
- Search by name or venue: partial, case-insensitive. Special characters like `%` and `_` are treated as plain text.
- Category: exact match from a fixed list.
- Date and price ranges: both ends included. A reversed range returns 400.
- No matches returns an empty list, not an error.
- Sold-out events are still shown.

### 5.6 Authentication

- Registration: validate email format. Password 8 to 128 characters. Duplicate email returns 409.
- Login: wrong password and unknown email return the same message, so attackers cannot tell which emails exist.
- Tokens: signed with a fixed algorithm (HS256), expire after 1 hour (default, to confirm).
- A token for a deleted user returns 401.
- The server refuses to start if the secret key is missing.
- Passwords are hashed (Argon2id, or bcrypt as a fallback). Never stored or returned in plain text.

### 5.7 Input rules

- Malformed IDs (not a valid UUID) return 400, not 404.
- Unknown fields return 400.
- Errors use one format: `{ "error": { "code", "message" } }`. Never show stack traces or SQL errors.

---

## 6. Open decisions (defaults to use unless the organizers say otherwise)

| Question | Default we will use |
|---|---|
| Category values | Concert, conference, sports, theatre |
| Event code format | 1 to 32 letters, digits, or hyphens; stored in uppercase |
| Can admins book tickets? | Yes, as ordinary users |
| Maximum ticket price | To choose (set a limit so totals stay in safe number range) |
| Token lifetime | 1 hour |
| Past events in the admin list | Not shown (the list endpoint shows only upcoming events) |
| Currency | Indian rupees (stored as paise) |
| Timezone | Store in UTC, show in the user's local time (Asia/Kolkata) |

**Ask the organizers, if possible:** category values, the max price, whether admins can book, and the exact deadline.

---

## 7. Testing plan

- **Unit tests:** validation rules, paise formatting, date range checks.
- **Integration tests:** every endpoint and every error case in section 5, against a real PostgreSQL database.
- **Concurrency tests:** many requests at the same time, using separate database connections. Example: 20 requests for 5 seats means exactly 5 succeed and 0 seats remain. Repeat each race several times to catch flaky results.
- **Rollback test:** force the booking insert to fail, then confirm the seat count did not change.
- **Time tests:** set event times relative to the database clock (for example, "started 1 second ago"). Do not use `sleep`.
- **Frontend tests:** forms, filters, disabled buttons, conflict messages, admin screens.

Commit the real test report under `docs/`. Do not write numbers before you have them.

---

## 8. Things to understand for the interview

- **Why not check seats in code before booking?** Two requests can read the same number at the same time. Only the database update, done in one step, is safe.
- **Why one transaction?** Reducing seats and creating the booking must succeed or fail together.
- **Why lock the event first?** It gives every operation the same lock order, which prevents deadlocks.
- **Why test with a real database?** Mocks cannot show constraints or locking behaviour.
- **Why not microservices?** Booking needs one consistent view of seats and bookings. Splitting it makes that harder, with no benefit at this size.
- **What would change at real scale?** Hot events would need queueing or waiting rooms, reservation holds during checkout, idempotency keys for retries, read replicas for search, and gateway-level rate limiting. None are needed here.

---

## 9. Two-day plan

**Day 1**
- Morning: project setup, migrations, auth tests, then auth code.
- Afternoon: event endpoints (tests first), constraints, admin rules.
- Evening: booking and cancellation (tests first), including concurrency tests. This is the riskiest part, so finish it before the UI.

**Day 2**
- Morning: frontend login, register, dashboard, search, booking, My Bookings.
- Midday: admin screens, error and empty states, responsive layout.
- Afternoon: test report, screenshots, README (setup, design notes, limitations, "My AI Usage"), `prompts/` folder, final commits, bundle check.

**Protect the last two hours.** If time runs short, cut cosmetic features first. Do not cut the concurrency tests, the Red/Green commit history, or the AI history export.

---

## 10. Final checklist

- [ ] Fresh repository, first commit after receiving the assessment
- [ ] All 11 endpoints and all required screens
- [ ] Real PostgreSQL with migrations
- [ ] Red, Green, Refactor commits with AI co-author lines where AI was used
- [ ] Concurrency tests for booking, cancel, and add-seats
- [ ] README: setup for backend and frontend, design notes, limitations, "My AI Usage"
- [ ] Screenshots and test report
- [ ] `prompts/` folder with unedited AI chat exports
- [ ] Repository link or verified `git bundle`
