# Counterfoil — Engineering Journal

**Assessment:** Incubyte Event Ticket Booking System  
**Period:** 11–13 December 2026  
**Status:** Local verification passed. Hosted smoke checks are partial and submission packaging remains open.

Counterfoil is a full-stack event reservation application. This journal records the development process, including mistakes and changes in direction. It complements [design-decisions.md](design-decisions.md), the API documentation, test reports, production instructions and original AI conversation records. It is not a substitute for any of them.

## 1. Reading the assessment — 11 December

The assignment requires a persistent database, token-based authentication, eleven REST endpoints, customer and administrator screens, meaningful tests and visible Red–Green–Refactor history. It also requires clean code and transparent AI assistance. The main risk is not displaying events; it is maintaining correct inventory when bookings, cancellations and administrator changes overlap.

I started by discussing the requirements with ChatGPT rather than generating the application immediately. I asked for a comparison of frameworks, databases and architectures, then passed the design to Claude and OpenCode for independent AI reviews. I compared their recommendations before deciding the stack. These were design reviews, not implementation audits or measured performance results.

### Design mistakes caught before implementation

| Problem | Investigation and decision | Evidence / qualification |
|---|---|---|
| A limit on available seats alone could prevent a valid cancellation after an administrator adds seats. | Walked through a booking, capacity increase and cancellation. Selected a separate capacity field and the invariant `capacity = available_seats + confirmed tickets`. Apply bounds to capacity rather than just available inventory. | Recorded in the brainstorming review. The example was arithmetic, not a concurrency experiment. |
| Checking event time in the same SQL statement that acquires a row lock might evaluate eligibility before a lock wait. | Compared transaction-start timestamps and wall-clock evaluation. Selected an event-first lock followed by a separate database-clock query. | Design correction; exact implementation and boundary test identifiers should be cross-checked with the repository. |
| A successful write followed by a lost response could be repeated. | Distinguished database atomicity from request idempotency. Considered optional idempotency keys; prioritized reconciliation and avoiding blind retries. | No claim of implemented idempotency or exactly-once network delivery. |
| Proposed restrictions could exceed the assignment. | Reviewed past-event creation, free-text categories, deletion, rescheduling and list limits against the PDF. Favored preserving booking history and allowing reviewers to exercise the required rules. | Additional policies are project decisions, not PDF requirements; see ADRs. |

The stack settled on TypeScript, Express, PostgreSQL with parameterized raw SQL, React/Vite/Tailwind and a feature-based modular monolith. I deliberately avoided microservices, payment processing and distributed locking because they would not help demonstrate the mandatory behaviors within the deadline.

## 2. Tooling and project foundation — 11 December

I requested a controlled scaffolding phase rather than one prompt that implemented the entire system. Codex installed/configured the project foundation and reported preserving the existing agent skills. Context7 and PostgreSQL guidance were used for documentation; the TDD, systematic-debugging and verification skills supported the workflow. Bee was evaluated and not adopted: the reviewed Codex adapter had missing references and its default workflow did not fit our test-first requirements.

The initial repository contained independent backend and frontend npm packages, strict TypeScript, separate Express application/server entry points, Vite proxy configuration, PostgreSQL 16 development and isolated test services, Vitest and quality checks. `AGENTS.md` recorded the craftsmanship and approval rules. I reviewed the staged file list and worked through the initial Git commit and remote setup.

### First proxy issue

The initial scaffold smoke test exposed a failed proxy match for `/api?probe=1`. Codex corrected the route match and reran the check successfully. The underlying implementation detail is not reproduced here because the actual patch was not recovered for this journal. The lesson was to exercise the real request boundary, including query strings, rather than relying only on a successful frontend build.

**Checkpoint:** 29 tests passed (25 backend unit, two HTTP, one PostgreSQL integration and one frontend). Both packages passed clean installation, type checking, lint, formatting and build; both local PostgreSQL services were healthy. Backend line/statement coverage was 73.33% at this scaffolding checkpoint, not business-feature coverage. The first commit timestamp reported by the later Stage 4 audit was 11 December, 8:39:38 PM IST.

## 3. Database development — my hands-on work

I wanted to learn PostgreSQL beyond using an ORM. I worked through the schema and migration files manually with guidance from ChatGPT, while Codex prepared the integration tests. I learned to use `psql` inside the Compose services, distinguish development and test databases, and inspect the effects of SQL constraints. The division of work was deliberate: AI-assisted tests first, manual SQL implementation and verification afterward. This does not mean the SQL was written without AI guidance.

The schema was developed incrementally: users, then events and bookings. The chosen model uses UUID keys, foreign keys, unique normalized identifiers, integer quantities and monetary minor units, timestamps with time zone, role/status checks and inventory bounds.

### Issue: integration tests refused to start

- **Problem:** PostgreSQL tests failed with `TEST_DATABASE_URL is required for PostgreSQL integration tests`.
- **Root cause:** The dedicated test connection was not explicitly supplied. This was a safety guard, not a broken migration or an intended feature RED.
- **Investigation:** Read the failure from the test helper and checked the separate test environment configuration.
- **Decision:** Supply the local test configuration rather than weakening the guard or falling back to `DATABASE_URL`.
- **Verification:** Subsequent schema test runs reached PostgreSQL. The scaffold report also recorded rejection of hosted database URLs and failure with only `DATABASE_URL` present.
- **Lesson:** A failing test is useful only when it fails for the expected reason. Environment failures are not evidence of an unimplemented business rule.

### Issue: normalized email constraint did not normalize input

- **Problem:** In the users-schema run, two tests failed and fourteen passed. PostgreSQL rejected uppercase email with `users_email_normalized`; a test expecting unique-constraint SQLSTATE `23505` instead encountered the normalization check.
- **Root cause:** A CHECK constraint validates a value; it does not transform it. The initial schema assumed normalization outside the database, while the test expected database normalization before uniqueness enforcement.
- **Alternatives:** Normalize in the application and reject unnormalized direct SQL; use an expression index; or normalize at the database boundary.
- **Decision:** Add a normalization trigger before validation and retain the uniqueness/normalization constraints. Reapply the uncommitted migration in the disposable local environment rather than modifying committed production history.
- **Verification:** The transcript records the subsequent users-schema milestone as sixteen passing integration tests. The exact final migration and trigger definition should be linked to its commit during final review.
- **Lesson:** Agree on the contract before implementation. Normalization, validation and uniqueness are different operations.

### Issue: event schema referenced a missing column

- **Problem:** Applying `003_create_events.sql` produced `ERROR: column "event_code" does not exist`.
- **Investigation:** The SQL error pointed to the constraint referencing the column; Docker merely surfaced PostgreSQL's error. The conversation identified a missing declaration or naming mismatch as the likely cause; the exact original typo is not established by the recovered excerpt.
- **Decision:** Align the column declaration and constraints, and use `psql -1 -v ON_ERROR_STOP=1` for atomic application of the migration.
- **Verification:** The later backend and full-stack integration milestones passed. The immediate corrected SQL execution output should be checked in the original transcript before claiming a specific result.
- **Lesson:** Read the database error before changing infrastructure; do not let a multi-statement migration partially apply.

### Genuine schema RED evidence

Codex added 24 events/bookings schema integration tests without writing those migrations. All 24 failed with PostgreSQL SQLSTATE `42P01` (missing relations). The 16 existing integration tests and 27 backend unit/HTTP tests remained green. This is concrete evidence of test-first ordering. Later green checkpoints are documented below; the exact matching RED/GREEN commit hashes should be linked after a final Git audit.

### Moving from manual SQL to automated migrations

Manual execution helped me understand the schema, but repeated setup and resets are unsuitable for CI or production. The subsequent development discussions record migration transaction handling, concurrent execution/advisory locking and checksum mismatch issues. The chosen direction was versioned SQL with an automated runner, transactional application, serialized migration execution and checksum verification of applied files.

A later recovered development report records four RED cases: concurrent migration execution, SQL escaping the enclosing rollback through a migration-level `COMMIT`, edited migration SQL, and missing automated setup. The runner used transaction-scoped PostgreSQL advisory locks, rejected migration-level `COMMIT`, and verified SHA-256 checksums of applied SQL. The corresponding checkpoint reported 50 integration tests and 33 unit/HTTP tests passing.

The exact failed commands and checksum recovery sequence were not recovered. Review the migration runner tests and original Codex transcript for those details. The practical lesson is to treat applied migrations as immutable and resolve changes through new migrations rather than silently accepting a different historical checksum.

## 4. Backend feature development and manual API testing — 12 December

Codex assisted with authentication, authorization, event operations, search, booking and cancellation in incremental TDD cycles. I used the specification and earlier design discussion to review the behaviors and used Postman to understand requests, validation, tokens and account ownership. The Myself branch records the hands-on learning and troubleshooting process. The backend was reported at 253 passing tests before frontend work.

The following debugging items were recovered from that branch's prior discussion. The precise logs and individual fix commits are not all available in the retrieved excerpts; they are intentionally recorded as issue summaries rather than reconstructed transcripts.

| Issue | Investigation / lesson | Verification status |
|---|---|---|
| Docker daemon unavailable | Distinguish a stopped local service from SQL or application failure; restore infrastructure before testing. | Exact restart commands and output not recovered. |
| PostgreSQL connection warnings | Inspect connection configuration rather than treating every warning as a failed connection. | Exact warning and resolution require transcript confirmation. |
| Immutable Argon2 mock | Mocking a module export is not always supported; test seams or real behavior may be more useful. | Exact change to the mock/test requires confirmation. |
| Missing JWT secret | Fail-fast configuration makes missing signing material a startup/configuration issue rather than an authentication mystery. | Later configuration and hosting checks passed; individual error output not recovered. |
| Postman variable resolution | Inspect resolved URL, authorization header and active environment rather than assuming the variable contains the intended value. | Exact requests not recovered. |
| String instead of integer price | A JSON string is not an integer number. Strict request validation is intentional; correct the request rather than weakening the contract. | Exact response status and payload require confirmation. |
| Both bookings belonged to one customer | The authenticated JWT identity, not the intended test scenario or a UI label, determines booking ownership. Switch accounts/tokens before testing isolation. | Stage 4 browser audit later exercised account switching and isolation. Exact manual retest requires confirmation. |

### Booking integrity

The most important backend decision was to use PostgreSQL transactions for inventory mutations. A booking and the seat decrement must succeed or fail together; cancellation changes state and restores seats only once. The design uses event-first row locks, database-clock eligibility and historical booking prices. The database is the authoritative source even if the frontend shows stale availability.

The Stage 4 audit later exercised concurrent booking and seat addition and recorded capacity 205, reserved 161 and available 44. The arithmetic reconciles. This is one observed integration/browser scenario, not a throughput benchmark or proof of unlimited scale.

## 5. Frontend development and browser authentication — 12–13 December

While Codex handled frontend implementation (the Astra conversation), I continued manual backend work and organized the assessment evidence. I discussed the design direction with Claude and consolidated the Counterfoil concept into implementation instructions. The visual identity uses printed-ticket geometry, typography, AmbientPaper and a practical administrator ledger rather than a generic dashboard. An early frontend checkpoint reported React 19 and Tailwind 4, Bricolage Grotesque and IBM Plex Mono, and an editorial beige/vermilion ticket design. It reported eight passing frontend tests and successful build, type checking, lint and formatting, with browser checks from 360 to 1440 px. At that checkpoint the session was lost on refresh. The recovered reports establish these design features; exact visual research sources and asset authorship should be checked in the original UI conversation.

The authentication model evolved from bearer-only API use to a browser session based on a host-only HttpOnly JWT cookie. This addressed the need for refresh persistence without putting JWTs in browser storage. Cookie authentication required CSRF defenses, so the design uses exact Origin validation and a custom header. Bearer clients such as Postman remain supported. Session and logout endpoints extend the eleven required API routes; registration automatically signs in the browser in the later implementation.

The UI handles event search, reservations, cancellation, admin management and conflicting inventory. Stage 4 browser checks exercised refresh, filters, repricing, historical totals, account switching, expiry, cancellation and uncertain mutation recovery. Keyboard activation, focus containment/restoration, Escape dismissal and reduced-motion behavior passed the exercised checks. These are scoped checks, not accessibility certification.

## 6. Stage 4 — audit and measured weaknesses

The Stage 4 report examined a clean checkout at `3b3eb41` and recorded 361 passing tests: 53 backend unit, 28 HTTP, 196 PostgreSQL integration and 84 frontend. Overall line coverage was **90.76%** (backend 89.24%, frontend 91.81%). These values are historical and must not be relabeled as coverage of the latest code.

The audit reported all eleven original endpoints and the required functional flows. It found no critical application security or booking-integrity issue within its scope, but held submission because of incomplete AI records, attribution inconsistencies and packaging. This is not the final security report.

### Layout stability issue

- **Problem:** Authenticated pages had variable layout shift despite strong median performance scores. Worst observed CLS values were 0.425 on Events and 0.689 on Box Office.
- **Root cause:** Loading-state transitions changed main content/footer geometry.
- **Alternatives:** Leave the UI as-is, hide content during load, or reserve space with stable navigation and responsive skeletons.
- **Decision:** Reserve navigation/content space and use responsive loading skeletons while preserving the visual design.
- **Verification:** Stage 5A production documentation reports a separate delayed-API Chromium experiment at 390 and 1440 px where the largest observed shift score fell from about 0.085 to zero. The two experiments have different conditions and should not be directly equated.
- **Lesson:** A high best-case Lighthouse score can hide poor loading behavior. Inspect repeated runs and slow-response states.

Stage 4 also reported Chromium passing, with Firefox and WebKit unavailable at that time. Later checks added WebKit successfully; Firefox still timed out at launch. No Firefox result is claimed.

## 7. Stage 5A — production hardening

The next checkpoint added network/account-specific authentication throttling, production routing, configurable host/port and proxy settings, generic production error responses, frontend CI verification and database TLS/migration configuration. Express was able to serve the built SPA with direct navigation while missing API paths retained JSON errors.

The report records 378 passing tests (93 backend unit/HTTP, 199 PostgreSQL integration, 86 frontend), fresh locked installs, lint, type checks, formatting and builds. It also records zero npm audit vulnerabilities at that checkpoint. That dependency scan is historical and is not a complete security assessment.

The first Render Blueprint used the paid Starter plan to obtain a pre-deployment migration command. This did not meet the intended free hosting budget. The subsequent design switched to Render Free with manual production migrations using a separate direct Neon connection. This was a configuration/design correction, not a failed paid deployment; Stage 5A explicitly reported that no service had been provisioned yet.

## 8. Split deployment — 13 December

The initial production direction was Express serving both frontend and backend on Render. I then selected Cloudflare Pages for static frontend delivery, with a Pages Function forwarding API calls to Render Free and PostgreSQL hosted on Neon Free. This preserves a same-origin browser API while using Cloudflare for static files. It also avoids moving the full Node backend and Argon2 into the Workers runtime.

The split deployment introduced a new trust boundary: direct requests to Render could bypass the Pages proxy, and trusting caller-supplied forwarded IP headers would undermine rate limiting. The documented solution is a server-side shared proxy secret, a Cloudflare-attested client address, rejection of missing/invalid proxy authentication, one upstream request without redirects, and no automatic mutation retry. The Render liveness endpoint remains public. The application can still serve a same-origin Express fallback when proxy mode is intentionally disabled.

Production database instructions separate the direct migration connection from the pooled application connection, require verified TLS and exclude development seeding. Secrets belong only in server-side settings, not `VITE_*` variables or Git. The documented rollback procedure considers schema compatibility as well as frontend/backend revisions.

### Local split-deployment verification

The latest recovered development report records **390 passing tests**: 93 backend unit/HTTP, 201 PostgreSQL integration and 96 frontend. Both packages passed type checks, lint, formatting and builds. The proxy integration test used the actual Function handler, a real Express listener and disposable local PostgreSQL. Wrangler compiled the Function and served a local SPA deep link, static asset and fail-closed API response with dummy bindings.

### Production status

The project owner reports production deployment complete at [counterfoil-9cx.pages.dev](https://counterfoil-9cx.pages.dev), with the source at [GitHub](https://github.com/PrathamMevada23/Event_Ticket_Booking_System). This journal does not independently verify the hosted deployment or claim that the production smoke checklist passed. The recovered deployment document was written before those hosted checks. Exact deployed revisions, migration output and hosted browser/API check results must be added from the actual deployment evidence when available. In particular, verify that the intended revision is live rather than inferring successful promotion from a local build or an earlier successful deployment.

## 9. AI attribution and evidence handling

The assessment prescribes `Co-authored-by: AI Tool Name <AI@users.noreply.github.com>` with two empty lines before the trailer. During development the prescribed email appeared to map to an unrelated GitHub account named `ai` (recorded as ISSUE-009). This is an apparent identity-matching collision, not evidence that the account contributed code. The project subsequently used alternative attribution formatting in some commits; its acceptance by Incubyte is unconfirmed.

The Stage 4 audit examined 30 commits: 11 identifiable RED checkpoints, 26 commits with recognized co-author trailers, three with attribution in the subject, four using a different email, and one (`401caca`) with no AI attribution. These categories can overlap. The report also found that none of the stored messages matched the exact two-empty-line convention. The authorship of `401caca` must be confirmed; do not assume it was manual or AI-assisted.

The same audit found six local Codex sessions without matching native exports at that time, including ongoing/subagent sessions. It scanned 259 reachable Git blobs and reported no confirmed live JWTs or private keys, but local paths and author emails remained. This was a pattern scan, not a guarantee of absence of sensitive information. Preserve native records, review permitted privacy redactions and reconcile exports before submission. Do not manufacture history or rewrite commits merely to make TDD or attribution appear compliant.

## 10. Checkpoints and remaining work

| Checkpoint | Passing tests | Coverage qualification |
|---|---:|---|
| Phase 0 scaffold | 29 | Backend lines/statements 73.33%; scaffold only |
| Migration-runner milestone | 83 | 50 PostgreSQL integration, 33 unit/HTTP; reported development checkpoint |
| Backend milestone | 253 | Count reported in earlier branch discussion |
| Stage 4 | 361 | Overall line coverage 90.76%; clean checkout `3b3eb41` |
| Stage 5A | 378 | No new coverage measurement reported |
| Split deployment local verification | 390 | Latest recovered development checkpoint; coverage not refreshed |

### Final local review · 13 December

At `9bd9936` the polling and wordmark behaviours were already implemented. The category regression reproduced two options for one case-insensitive filter. The dropdown fix brought the 399-test baseline to [400 passing cases](test-report.md) with 91.24% combined line coverage. The [local workload](performance-report.md) reconciled 186 cancellations. The [security review](security-report.md) separates local tests from four hosted read-only checks. This working tree has not been deployed.

Remaining work before sign-off

- Verify deployment revisions, migrations, cookie attributes, origin rejection, rate limits and booking/cancellation through the public domain.
- Reconcile native AI sessions, permitted redactions, attribution discrepancies and final submission packaging.
- Confirm manual implementation versus AI-generated changes from the original Git history and transcripts.

## 11. Personal lessons

The most useful part of the exercise was seeing how a small booking application depends on database constraints, transactions, explicit authentication and reproducible verification. Writing SQL manually helped me distinguish validation from transformation. Postman helped me understand that the server uses the authenticated identity rather than my intended test account. The review cycle showed that AI can propose plausible but incorrect designs, so I need to test assumptions rather than accept confidence as evidence. Deployment added a separate lesson: a passing local application is not automatically a verified hosted application.

## Evidence and scope

This journal was compiled from the official four-page assessment, the initial engineering design, Claude design review, OpenCode final design review, brainstorming transcript, PostgreSQL help transcript, recovered INT Prep branch discussion, Stage 4 audit, Stage 5A hardening report, browser authentication discussion, production instructions and the owner's 13 December status update. Repository-relative references are used where available; native conversation records belong in `prompts/`. The source reports were reviewed, but this documentation pass did not run the application, inspect every source-code revision or repeat tests. Items marked for confirmation should be reconciled with original evidence before presenting them as exact implementation facts.
