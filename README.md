# Counterfoil

**A full-stack ticketing system where customer bookings and box-office operations share one concurrency-safe inventory.**

[Live demo](https://counterfoil-9cx.pages.dev) · [Repository](https://github.com/PrathamMevada23/Event_Ticket_Booking_System) · [Run locally](#run-locally) · [Test report](docs/test-report.md) · [My AI Usage](#my-ai-usage)

Customers can discover events, reserve tickets at a reviewed price, track bookings and cancel eligible reservations. Administrators use **Box Office** to manage events and the same inventory. The interesting part is what happens *between clicks*: simultaneous requests, event start times, changing prices and account changes must not break the rules. Register to explore the customer experience, or [seed a local administrator](#administrator-access-for-reviewers) to try both roles.

![Counterfoil programme showing dates, venues, prices, remaining seats and a disabled sold-out event](docs/screenshots/final/programme1440.png)

## The problem

Incubyte’s Event Ticket Booking System kata requires a persistent REST API and a responsive React application. A booking must reduce availability, preserve the price paid and appear in the buyer’s history. Only the buyer can cancel, and cancellation must restore the seats exactly once.

Consider two customers who each request the last two seats. Both browsers can show two available. The server must decide which request succeeds, even if the event starts or the price changes while one request waits.

The assessment defines the booking rules. It leaves decisions such as rescheduling after a sale, handling stale prices and recovering from a lost response to the implementation. I used those cases to define what the database, API and interface should each guarantee. The [architecture decisions](docs/design-decisions.md) record the alternatives and trade-offs.

## Engineering highlights

| Challenge | Design choice and evidence |
| --- | --- |
| **Two customers, one remaining inventory** | PostgreSQL row locks and a single transaction serialize reservations. Concurrent booking and rollback behavior are covered by integration tests. |
| **A request waits until the event starts** | Recheck the start time with the database clock *after* acquiring the event lock, not only when a request arrives. |
| **The price changes during confirmation** | The browser submits its reviewed unit price; the booking transaction rejects a mismatch and asks for explicit reconfirmation. |
| **Seats must return exactly once** | Cancellation is ownership-scoped and transactional; capacity, availability and confirmed bookings are reconciled. |
| **A hidden tab keeps old administrator content** | A real CI failure exposed a missed cross-tab session notification. A pre-paint subscription fixed the race without weakening the test. |
| **Tests should establish behavior, not just coverage** | The Git history contains failing booking tests followed by implementation; local concurrency runs and a 400-test regression suite add independent evidence. |

These are implemented decisions, not features supplied by an external service. For the development process behind them, see the [engineering journal](docs/ENGINEERING_JOURNAL.md) and [TDD history](#test-driven-development-and-debugging).

## What you can do

| Customers | Administrators |
| --- | --- |
| Register, sign in and return to a filtered programme after refresh. | Use all customer features and open the inventory ledger. |
| Combine name, venue, category, date and price filters. See exact availability, including sold-out events. | Create and edit events, with duplicate codes rejected on both operations. |
| Choose a quantity, review the total and confirm. Booking is disabled for sold-out or started events. | Compare capacity, confirmed tickets and remaining seats. Preview a seat increase before applying it. |
| View confirmed and cancelled tickets in **My Bookings** and cancel eligible reservations. | Delete or reschedule an event while it has no booking history. |

The interface shows Indian rupees and IST. Keyboard users can move through dialog controls with Tab, dismiss an idle dialog with Escape and return to the triggering control when it remains available.

## Run locally

Use Git, Node.js **22.13 or later within 22.x**, npm, curl, Docker with Docker Compose v2, and a Bash or zsh shell. Start Docker first. The default setup uses loopback ports `5432`, `5433`, `3000` and `5173`.

### 1. Install and prepare PostgreSQL

Run these commands in a fresh checkout. Use a shell without existing database or production environment variables, since exported values take precedence over the local files.

```sh
git clone --depth 1 https://github.com/PrathamMevada23/Event_Ticket_Booking_System.git counterfoil
cd counterfoil
(cd backend && npm ci)
(cd frontend && npm ci)
cp backend/.env.example backend/.env
cp backend/.env.test.example backend/.env.test
docker compose up -d --wait
docker compose ps
(cd backend && npm run migrate)
```

Both services should be healthy. The four migrations create the development schema. Repeating the migration command should report no pending migrations. The shallow clone is enough to run the app. [Browse the full history](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/commits/main/) to review TDD and attribution.

| Setting | Local configuration |
| --- | --- |
| `DATABASE_URL` in `backend/.env` | The example matches the persistent Compose development database `event_booking` on port 5432. |
| `TEST_DATABASE_URL` in `backend/.env.test` | The separate `event_booking_test` role and database on port 5433. Keep this on local PostgreSQL only. |
| `JWT_SECRET` | Generate it in the API shell below. A new key invalidates previously issued tokens. For persistence, keep a private value of at least 32 bytes in the ignored backend environment file instead. |
| `APP_ORIGIN` and `API_PROXY_TARGET` | The backend expects the exact browser origin `http://127.0.0.1:5173`. Vite forwards API calls to `http://127.0.0.1:3000` by default. No frontend environment file is needed. |

The examples are for local use only. If you override database ports or passwords in the [root environment example](.env.example), apply those settings in a root `.env` and update the matching backend URLs. Keep real credentials out of Git.

### Administrator access for reviewers

Optional, but recommended on a fresh database. From the repository root, supply an unused local email and a password of 8–128 characters. The prompt hides your input.

```sh
(
  cd backend || exit 1
  export SEED_ADMIN_EMAIL=reviewer@example.test
  printf 'Choose a local admin password: '
  IFS= read -rs SEED_ADMIN_PASSWORD || exit 1
  printf '\n'
  export SEED_ADMIN_PASSWORD
  npm run seed:dev
)
```

The [development seed](backend/src/database/development-seed.ts) creates one administrator and three future events. It requires a loopback development URL without query options and refuses production mode. Rerunning it keeps existing events and admin passwords. It refuses to promote an existing customer.

After starting both servers below, sign in with the local email and password. In **Box Office**, create a future event, edit it, add seats and delete it before anyone books. Use a second event to try booking and cancellation. Even cancelled history prevents deletion and rescheduling. Public registration always creates a customer. Production administrator credentials are private.

### 2. Start the API and web app

In **terminal one**, from the repository root, generate a temporary signing key and start Express.

```sh
export JWT_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))')"
cd backend
npm run dev
```

In **terminal two**, start from the same repository root.

```sh
curl -fsS http://127.0.0.1:3000/api/health
cd frontend
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) with cookies enabled. Keep the numeric hostname throughout. Switching to `localhost` changes the browser origin. The health endpoint reports HTTP liveness only. Loading the seeded programme after login also exercises the database.

## Architecture

The application has one Express service with separate authentication, event and booking modules. A single backend lets a booking and its inventory update share one PostgreSQL transaction. Explicit SQL makes the statements and their lock order visible during review.

```mermaid
flowchart TD
    Browser["Browser"] -->|HTML, CSS and JavaScript| Pages["Cloudflare Pages"]
    Browser -->|Relative /api requests| Proxy["Pages Function"]
    Proxy -->|HTTPS with shared secret| API["Express on Render"]
    API --> Auth["Authentication and authorization"]
    Auth --> Events["Events and inventory"]
    Auth --> Bookings["Bookings and cancellations"]
    Auth -->|User accounts| DB[("PostgreSQL on Neon")]
    Events -->|Parameterized SQL| DB
    Bookings -->|Transactions| DB
```

- **Browser.** React manages navigation through the History API. The [API client](frontend/src/lib/api.ts) uses same-origin requests. Local development substitutes Vite’s proxy for the Pages Function.
- **Production boundary.** The [Pages Function](frontend/functions/api/%5B%5Bpath%5D%5D.ts) forwards only API traffic to the configured Render origin. It supplies a server-side secret and the Cloudflare client address. Express checks both before accepting protected traffic in proxy mode. Health remains public.
- **Identity.** Passwords are hashed with Argon2id. Browser login sets a host-only, HttpOnly, SameSite=Strict JWT cookie, marked Secure over HTTPS. Protected browser calls identify the expected account, and writes require the configured Origin. API clients can use bearer tokens. An invalid explicit bearer token cannot fall back to a cookie.
- **API.** Routes validate input with Zod. Services enforce business rules and repositories execute parameterized SQL. Express checks administrator roles and scopes booking queries to the signed-in user. The [API reference](docs/api.md) covers all 11 assessment endpoints plus browser session inspection and logout.
- **Delivery.** [GitHub Actions](.github/workflows/backend.yml) checks both packages on pushes and pull requests. On 13 December 2026, the Render service dashboard showed **After CI Checks Pass** selected for Auto-Deploy; the screenshot alone does not establish whether that selection was saved. The checked-in [Blueprint](render.yaml) may express a different default, so the effective service setting should be verified separately. Cloudflare Pages has its own Git-triggered deployment process, which is not described as a coordinated CI-gated release. Database migrations remain manual. See the [production guide](docs/production.md) for setup and rollback.

### Technology stack

| Area | Components |
| --- | --- |
| Frontend | React 19, TypeScript, HTML, CSS, Tailwind CSS 4, Vite 7 |
| Backend | Node.js 22, Express 5, TypeScript 5.9 |
| Database | PostgreSQL 16 locally and in CI, `pg` connection pool, versioned SQL |
| Validation and authentication | Zod 4, `argon2`, `jose`, `express-rate-limit` |
| Tests | Vitest 4, Supertest, React Testing Library, jsdom, PostgreSQL integration tests |
| Development | npm lockfiles, Docker Compose, `tsx`, ESLint, Prettier |
| Hosting and CI | Cloudflare Pages and Functions, Render, Neon, GitHub Actions |

## How a booking stays consistent

The [migrations](backend/migrations/) define three domain tables. Each booking references one user and one event by UUID. Users have unique normalized emails. Event codes are trimmed and uppercased before uniqueness checks. Each booking stores its quantity, total in paise, booking time, status and any cancellation time.

The rule checked after competing operations is **capacity = available seats + tickets in confirmed bookings**. PostgreSQL constrains availability to the range from zero to capacity. The application maintains the cross-table total through transactions.

1. The [booking service](backend/src/features/bookings/bookings.service.ts) opens a `READ COMMITTED` transaction on one connection and locks the event row with `SELECT … FOR UPDATE`.
2. After the lock is acquired, a separate query compares the start time with `clock_timestamp()`. A request that waited past the start is rejected. A positive whole ticket count must fit the locked inventory.
3. The browser sends the reviewed unit price in `X-Counterfoil-Price`. A mismatch returns `409` without reserving seats. The customer must confirm the new price. Clients omitting this optional header book at the locked price.
4. The service calculates the total with integer arithmetic, decreases availability and inserts the booking in one transaction. The stored total survives later price changes. The API returns it as a decimal string to preserve precision.

Cancellation first locates the caller’s booking, then locks the event and the owned booking in that order. It rechecks status and time before returning seats and marking the booking cancelled together. A second cancellation cannot return them again. Seat additions increase both capacity and availability under the event lock.

## Test-driven development and debugging

The [engineering journal](docs/ENGINEERING_JOURNAL.md) records the decisions behind the tests. The booking work shows how a requirement became an executable check.

| Step | Evidence |
| --- | --- |
| Red | [`94b0e0e`](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/commit/94b0e0e) added 32 booking integration cases. The [development record](prompts/codex/06_Backend_TDD_and_Readiness_Notes.txt) shows 31 failed. Existing authentication already satisfied the anonymous-request case. |
| Green | [`e7217ed`](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/commit/e7217ed) implemented the routes and added two edge cases. All 243 backend tests at that checkpoint passed. Separate connections exercised contention, and a forced commit failure tested rollback. |
| Refactoring | Booking reused the event module’s lock query, extended to return price and availability. Later, [`9bd9936`](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/commit/9bd9936) moved repeated frontend refresh work into [useRevalidation](frontend/src/lib/useRevalidation.ts). These changes were part of feature commits. |

Three corrections changed the design or implementation.

- **Email normalization.** Two of 16 schema tests failed because a SQL `CHECK` rejected mixed case before uniqueness could be tested. A [before-write trigger](backend/migrations/002_complete_users.sql) now normalizes the input. The constraints remain in place.
- **Hosting.** The first Render plan relied on a paid pre-deploy migration step. The free-tier design uses manual migrations and a Pages proxy. The new boundary required a way for Express to distinguish proxied requests from direct calls. [Proxy integration tests](backend/tests/integration/pages-proxy.test.ts) exercise that boundary locally.
- **Account switching.** [CI on e62733f](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/actions/runs/49109627224) left the administrator ledger visible after an account change. A local trace showed that the test could send the notification before the receiving channel existed. [The fix](frontend/src/features/auth/useSession.ts) subscribes in a layout effect before the private view paints. The unchanged test passed 30 consecutive local runs and the next CI run passed.

## Test and check

With both databases running, execute these commands from the repository root.

```sh
(cd backend && npm test && npm run test:integration)
(cd frontend && npm test)
(cd backend && npm run typecheck && npm run lint && npm run format:check && npm run build)
(cd frontend && npm run typecheck && npm run lint && npm run format:check && npm run build)
```

Integration tests migrate a fresh schema and drop it on teardown. The guard requires the dedicated test database and role on `127.0.0.1` with an explicit port. Never forward a hosted database to the test port.

### Results at `fca9b48` · 13 December 2026

Both jobs passed in [Counterfoil checks](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/actions/runs/49110767582). A clean local run reproduced the results.

| Suite | Passed |
| --- | ---: |
| Backend unit | 57 |
| Backend HTTP | 36 |
| PostgreSQL integration | 202 |
| Frontend and proxy | 105 |
| **Total** | **400** |

- **Coverage.** Four V8 maps merged by source location covered **1,199 of 1,314 lines (91.24%)** across 55 backend and frontend source files. The denominator excludes SQL, CSS and the Pages Function. The [test report](docs/test-report.md) explains the measurement and earlier browser checks.
- **Performance.** Two short local runs completed 2,232 measured requests with zero failures. All 372 bookings were cancelled and inventory reconciled. With 100 concurrent users, the 95th percentile response time was 105.2 ms in one run and 111.2 ms in the other. The [workload report](docs/performance-report.md) describes the loopback setup and its limits.
- **Security.** The [defensive review](docs/security-report.md) covered authentication, access control, proxy handling, dependency audits and local failure cases. It confirmed no Critical or High finding within that limited scope; Daybreak was unavailable and no comprehensive offensive penetration test was completed. **Separate manual production checks** by the project owner and an external tester exercised registration, login, event browsing, booking three tickets, viewing My Bookings, cancellation and seat restoration (167 → 170). These observations do not replace repeatable hosted security checks, and production administrator CRUD, full deployed-revision attestation and migration-state inspection were not established by the audit.

## Counterfoil in use

These captures use local sample records. The booking archive keeps the issued total beside the cancellation action. The administrator ledger shows how reserved and available seats divide the same capacity.

![My Bookings with a confirmed ticket and cancellation action](docs/screenshots/final/archive1440.png)

![Box Office ledger showing capacity, reserved seats, availability and administrator actions](docs/screenshots/final/ledger1440.png)

[Mobile ticket confirmation](docs/screenshots/final/issued390.png) · [Tablet seat addition preview](docs/screenshots/final/extension768.png) · [All screenshots](docs/screenshots/)

## Known limitations and trade-offs

- Visible, online views normally refresh ten seconds after a read settles. Hidden tabs pause polling and failed reads back off. Other customers may book between refreshes, so the server checks availability again.
- A lost response can leave the outcome of a write uncertain. The interface refreshes inventory and history without automatically repeating the write. A matching record alone cannot prove which request created it.
- Sessions expire after one hour without renewal. Logout clears the browser cookie. Independently retained bearer tokens remain valid until expiry.
- The free API host may need time to wake up. Throttling counters are process-local. Local burst measurements do not establish hosted capacity. Recorded browser checks used Chromium, with Firefox, WebKit and screen-reader coverage still open.

## My AI Usage

I used AI throughout the project, from reading the brief to investigating the last CI failure. I chose the rules I wanted to enforce, reviewed the proposed changes and used tests and database records to check the results.

| Tool | How I used it |
| --- | --- |
| ChatGPT | I worked through the assessment, compared design proposals, discussed PostgreSQL constraints and authentication, and used it to help diagnose SQL errors. |
| Claude | I asked for a critique of the initial architecture and explored visual directions for the ticket interface. |
| OpenCode | I used a second design review to compare the initial proposal with Claude’s recommendations, particularly around transactions, testing and scope. |
| Codex | I used it to scaffold the project, write substantial portions of the application and tests, refactor shared logic, investigate failures, configure deployment, run checks and prepare documentation, including this README. |

I asked Codex to stop after writing failing schema tests so I could work through the SQL and migrations myself with ChatGPT’s guidance. I also exercised the APIs in Postman and checked the resulting PostgreSQL records. Those checks helped me understand why the signed-in user determines booking ownership. The [backend exchange](prompts/codex/06_Backend_TDD_and_Readiness_Notes.txt) records that work. I cannot establish line-by-line authorship from the commit author alone.

One design I challenged tracked only available seats. If ten seats sell out, an administrator adds five and all ten tickets are cancelled, the correct result is fifteen available seats. Keeping capacity separately made that rule testable. I also asked for the time check to happen after the database lock. A request can be valid when it starts and too late when it reaches the front of the queue.

### MCP, agent skills and connected tooling

AI assistants were not the only tools in the development workflow. The available conversation evidence also describes **documentation retrieval, reusable agent skills and tool-assisted reviews**. They helped the *development process*; they are not dependencies or features of the deployed ticket-booking application.

| Kind of tooling | Recorded use | Boundary |
| --- | --- | --- |
| **MCP / documentation integration** | Context7 was used for documentation lookup and PostgreSQL guidance informed database reviews. | This supplied development context; Counterfoil does not host or require an MCP server to serve users. |
| **Agent skills** | Superpowers workflows for TDD, systematic debugging and verification were used through Codex. | Skills structured the agent's working method; tests and repository changes still needed independent review. |
| **Specialized integrations and review tools** | GitHub Actions, Postman and development-time checks supplied CI evidence, manual API feedback and reproducible failures. | These are distinct from AI plugins. I have not claimed use of a specific plugin without a verifiable session record. |

I used multiple assistants deliberately: ChatGPT for requirements and hands-on explanations, Claude and OpenCode for competing design reviews, and Codex for substantial implementation and verification. Cross-checking their suggestions mattered more than treating any one output as authoritative. The [AI conversation index](prompts/README.md) and [inventory](docs/ai-inventory.md) document the available evidence and its gaps.

The most useful habit I learned was to ask what observation would prove a suggestion wrong. Seeing a normalization check fail, or a message sent before a listener existed, gave me a clearer explanation than a passing test count alone.

### Attribution and original records

I used `Co-authored-by` trailers to credit AI assistance. At the documented `fca9b48` checkpoint, Git recognizes trailers in 36 of 40 commits. Four of those used an alternate address after a GitHub identity-matching concern. Three early credits appear in commit subjects, and `401caca` has no trailer. Only five commit messages contain the requested two blank lines before a credit. These figures describe that audited checkpoint, **not necessarily the latest commit count**.

**Why GitHub may show `@ai` as a contributor:** some historical trailers used `AI@users.noreply.github.com`. GitHub can associate that address with an account displayed as `@ai`. This is a contributor-identity matching artifact—not evidence that that GitHub account accessed the repository or authored its changes. The co-author trailers were intended to disclose AI assistance from the named tools; the [attribution inventory](docs/ai-inventory.md) explains the historical formatting and identity discrepancies. I have not rewritten published history to conceal them.

I would establish transcript capture and attribution checks at the beginning of my next project.

The [conversation index](prompts/README.md) links to the available original records, including 18 native Codex JSONL files. The [AI inventory](docs/ai-inventory.md) documents permitted redactions, interrupted reviews and remaining gaps. Codex 18 includes archive recovery and the README review. A separate Guardian thread remains outside the archive. Some ChatGPT excerpts lack opening context, and the parent conversations for the Claude and OpenCode design documents have not been recovered.

## Repository guide

```text
backend/
  migrations/       Versioned PostgreSQL schema
  src/              Express app, configuration, database and feature modules
  tests/            Unit, HTTP, PostgreSQL and browser checks
frontend/
  src/              React views, components, API client and refresh logic
  functions/api/    Cloudflare Pages reverse proxy
  tests/            Customer, administrator, session and proxy tests
docs/               Decisions, engineering journal, reports and screenshots
prompts/            AI records and reviewer index
.github/workflows/  Backend and frontend CI
```

[API contract](docs/api.md) · [Design decisions](docs/design-decisions.md) · [Engineering journal](docs/ENGINEERING_JOURNAL.md) · [Deployment and rollback](docs/production.md) · [Verification reports](docs/test-report.md) · [AI evidence](prompts/README.md)
