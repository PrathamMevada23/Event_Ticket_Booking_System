# Counterfoil — Architecture Decision Records

**Period:** 11–13 December 2026  
**Status:** Retrospective decision record; final implementation/security verification pending.

These records explain why Counterfoil takes its current architectural direction. They are not a second specification or a claim that every early proposal was implemented. Decisions marked **adopted** are supported by the development reports or current project status; **design / confirm** indicates that the exact implementation or policy needs reconciliation with the repository. Earlier alternatives are retained to explain trade-offs. See [ENGINEERING_JOURNAL.md](ENGINEERING_JOURNAL.md) for the chronological development evidence.

## ADR-001 — Specification-first and test-first development

**Status:** Adopted.

**Context:** The assessment evaluates development process, not only working screens. Inventory and authorization rules need explicit acceptance criteria before code is written.

**Alternatives:** Generate the whole application then test; use only a specification; use incremental SDD and TDD.

**Decision:** Define behavior and business invariants first, then implement in meaningful Red–Green–Refactor increments. Keep clear Git commits, review expected failure reasons, and refactor only when useful. Apply SOLID, KISS, DRY and YAGNI without forcing classes or abstractions.

**Reasoning and consequences:** This makes errors discoverable earlier and preserves a traceable implementation process. It costs more setup time than generating CRUD code in one pass. A failed environment setup is not a valid business-rule RED. Stage 4 identified eleven RED checkpoints, but final attribution compliance remains a separate issue.

## ADR-002 — PostgreSQL as the authoritative database

**Status:** Adopted.

**Context:** Users, events and bookings have relational integrity requirements and concurrent inventory updates.

**Alternatives:** MongoDB (flexible data model), SQLite (minimal setup), PostgreSQL (relational constraints and concurrent transactions).

**Decision:** Use PostgreSQL, with local PostgreSQL 16 through Docker Compose and Neon for production. Use a separate disposable test database; never use production as a destructive test target.

**Reasoning and consequences:** Foreign keys, uniqueness, CHECK constraints and row locks make critical guarantees explicit. SQLite is attractive for setup but has a different concurrent-write model. MongoDB supports transactions but would require a different modeling approach. PostgreSQL adds service/connection management and SQL knowledge; it is not inherently scalable without operational limits.

## ADR-003 — Feature-based modular monolith

**Status:** Adopted.

**Context:** Booking, cancellation and event inventory share a consistency boundary. The application has a small set of related features and a short deadline.

**Alternatives:** Unstructured CRUD, traditional MVC, full Clean/hexagonal architecture, microservices.

**Decision:** One Express backend with focused authentication, event and booking modules; separate HTTP concerns, business behavior and database access where useful. Independent `backend/` and `frontend/` TypeScript npm packages. Separate app construction from process startup.

**Reasoning and consequences:** Keeps transactions local and makes Supertest possible without binding the development server port. Avoids distributed coordination and speculative abstractions. Modules share deployment and database resources, so boundaries require discipline; independent service scaling is not provided.

## ADR-004 — Parameterized raw SQL and runtime validation

**Status:** Adopted.

**Context:** The critical behavior depends on understanding actual SQL locking, constraints and transactions. TypeScript alone cannot validate untrusted HTTP data.

**Alternatives:** Drizzle, Prisma, raw `pg`; handwritten validation versus schema-based validation.

**Decision:** Use `node-postgres` with parameterized queries and Zod at request boundaries. Use explicit SQL for database access and migration definitions. Do not interpolate user input into SQL.

**Reasoning and consequences:** Critical queries remain visible and explainable; no ORM abstraction is required to understand locks. Raw SQL involves more manual mapping and type discipline. Parameter binding protects values, not dynamic identifiers or SQL fragments, which must remain controlled. Runtime validation rejects wrong JSON types instead of silently coercing inputs unless the contract explicitly permits it.

## ADR-005 — Versioned migrations and normalized schema

**Status:** Adopted; runner mechanics reported in development checkpoint.

**Context:** Manual SQL setup became difficult to reproduce across development, test, CI and production. A normalization CHECK constraint initially rejected uppercase email instead of transforming it.

**Alternatives:** Manual scripts only; ORM-generated migrations; versioned plain SQL with a runner. Application-only normalization versus a database trigger plus constraints.

**Decision:** Develop explicit SQL migrations and automate their application. Preserve applied migration history. The recovered development checkpoint reports transaction-scoped PostgreSQL advisory locks, SHA-256 checksum verification and rejection of migration-level `COMMIT`. Normalize user emails before uniqueness checking using a database trigger; retain constraints. Use UUID primary keys, foreign keys and explicit role/status checks.

**Reasoning and consequences:** Repeatable setup and concurrent migration safety are more important than minimal initial setup. Database normalization protects direct writes as well as API writes. Triggers add implicit behavior that must be documented and tested. Checksums expose changed history rather than silently repairing it; production changes require forward migrations and schema-compatible rollback planning. The checkpoint reported RED coverage for concurrent execution, rollback escape, modified SQL and missing automatic setup, followed by 50 passing integration and 33 unit/HTTP tests. Confirm exact runner implementation and any subsequent changes against the source.

## ADR-006 — Capacity and inventory consistency

**Status:** Adopted architectural direction; verify exact constraint names and bounds in migrations.

**Context:** Available seats alone cannot express total capacity reliably when tickets are booked, seats are added and bookings are cancelled.

**Alternatives:** Track only available seats; derive availability entirely from booking aggregates; store capacity and available seats.

**Decision:** Maintain capacity and available seats with the invariant:

```text
0 <= available_seats <= capacity
capacity = available_seats + sum(confirmed booking quantities)
```

Booking decrements availability, cancellation restores it once, and add-seats increases both capacity and availability. Apply limits to total capacity.

**Reasoning and consequences:** The extra field makes valid cancellation possible after capacity additions and gives a clear reconciliation check. Stored availability is redundant data and therefore must be updated transactionally. Row-level CHECK constraints can enforce bounds but cannot alone enforce the cross-table aggregate equality; transaction logic and integration tests are necessary.

## ADR-007 — Transactional booking, cancellation and clock semantics

**Status:** Transaction safety adopted; exact lock/time implementation to confirm against source.

**Context:** Two requests may compete for the same seats; a cancellation can race another cancellation, event update or seat addition. A request can wait until the event starts.

**Alternatives:** Application read-check-write, process-local mutex, atomic conditional update, explicit database row locks, serializable transactions, distributed locks.

**Decision:** Use a database transaction and consistent event-first lock ordering. The reviewed design uses READ COMMITTED with `SELECT ... FOR UPDATE`, obtains database wall-clock time in a separate statement after lock acquisition, validates eligibility and inventory, writes related changes and commits on the same client. Cancellation must recheck owner/state and transition only once. Roll back incomplete work.

**Reasoning and consequences:** The database coordinates independent requests and processes; a JavaScript mutex cannot do that across deployments. Explicit row locks make multi-operation reasoning easier than a mixture of locking strategies. Requests for a popular event may serialize; keep transactions short and handle timeout/failure without leaking details. Consistent lock order reduces, but does not eliminate, deadlock risk. Stage 4 recorded a reconciled concurrent reservation/add-seats scenario; exact post-lock-time and rollback test cases should be linked from the final test report.

## ADR-008 — Historical price and exact monetary representation

**Status:** Adopted design; verify field widths and bounds from schema/API.

**Context:** A ticket's price may change after purchase. Floating-point arithmetic is unsuitable for exact integer currency accounting.

**Alternatives:** Floating-point price; exact decimal `NUMERIC`; integer minor units.

**Decision:** Use integer minor units (paise) and store booking total from the price at booking time. The reviewed schema uses BIGINT totals. Do not recalculate historical totals using current event price. Validate quantities and price bounds before multiplication.

**Reasoning and consequences:** Integer arithmetic is straightforward and preserves historical values. PostgreSQL BIGINT values may arrive as strings through `pg`; application mapping and JavaScript safe integer limits need explicit handling. A JSON string is not interchangeable with an integer unless the API explicitly defines it. This is a reservation system, not a payment or refund processor. Stage 4 exercised repricing and historical totals.

## ADR-009 — Event lifecycle and history preservation

**Status:** Design / confirm exact final policies in specification and API.

**Context:** The PDF does not define every admin lifecycle policy. Deleting an event with booking records can destroy history; changing start time can affect cancellation rights.

**Alternatives:** Cascade delete, soft deletion/archive, reject deletion when any booking history exists; restrict past-event creation or allow it and reject bookings.

**Decision:** Prefer restrictive foreign keys and clear conflict responses for events with booking history. Permit past-event creation so booking rejection can be exercised. Use normalized free-text categories rather than a closed enum. Keep inventory changes in the dedicated add-seats operation. Document rescheduling rules rather than inventing restrictions without reason.

**Reasoning and consequences:** Preserves history without introducing an archival lifecycle. Admin deletion is limited when history exists. Free-text categories improve flexibility but need consistent normalization. Confirm the implemented rescheduling, post-start edits, list pagination and bounds policies before treating them as final contract. These additional policies are not explicit assessment mandates.

## ADR-010 — JWT authentication with browser HttpOnly cookies

**Status:** Adopted.

**Context:** The API requires token authentication; the SPA needs refresh persistence without exposing its JWT to browser JavaScript. Postman already uses bearer tokens.

**Alternatives:** localStorage, sessionStorage, memory-only tokens, HttpOnly cookie with CSRF defense.

**Decision:** Retain JWT bearer compatibility for API clients; use host-only HttpOnly cookies for browser sessions (`counterfoil` locally, `__Host-counterfoil` in production). Production cookies are Secure, SameSite=Strict, Path=/, with no Domain attribute. Use exact Origin and custom `X-Counterfoil` header checks for cookie-authenticated mutations. Restore identity through a session endpoint and expire the cookie through logout. The recovered browser-auth report specifies a 3,600-second lifetime; confirm the deployed configuration before presenting this as a hosted measurement.

**Reasoning and consequences:** HttpOnly reduces direct token theft through script access but does not eliminate XSS or unauthorized actions by malicious scripts. Cookies introduce CSRF considerations, so explicit defenses matter. Host-only cookies require a stable public origin; changing hosts requires a new sign-in. Logout clears the browser cookie, not necessarily every previously issued bearer token. Do not imply refresh-token rotation or token revocation unless verified.

## ADR-011 — Server-side authorization and credential protection

**Status:** Adopted; final security assessment pending.

**Context:** Browser controls can be bypassed. Registration must not allow privilege escalation; booking history and cancellation must be scoped to the authenticated user.

**Alternatives:** UI-only authorization; trust client-supplied role/user ID; backend authorization with verified identity and ownership checks.

**Decision:** Use backend role enforcement, booking ownership checks, strict input validation and Argon2id password hashing. The approved design looks up the current role from the database rather than trusting a client or stale role claim. Use fail-fast secret configuration, generic errors and authentication rate limits. The browser auth design also addresses stale tabs after account switching by binding requests to the expected identity; confirm exact implemented mechanism in source.

**Reasoning and consequences:** Backend protection remains effective when clients send direct requests. Database role checks add a read cost but support current authorization. Argon2id deliberately consumes resources; throttling helps protect authentication endpoints. In-process limits reset on Render restart and are not distributed abuse protection. Final review must verify the actual configuration and adversarial cases; this ADR is not a security certification.

## ADR-012 — React SPA and frontend data boundaries

**Status:** Adopted for React/TypeScript/Vite/Tailwind; specific library usage to confirm from lockfile.

**Context:** The assessment requires React, Tailwind, responsive UI and customer/admin flows. Server inventory is authoritative and can change while a page is open.

**Alternatives:** Next.js/server-rendered app; plain React SPA; centralized client-state framework; lightweight React state and server-state tooling.

**Decision:** Use React, TypeScript, Vite and Tailwind with independent frontend build and relative `/api` requests. An early implementation report identified React 19 and Tailwind 4. The approved plan favored React Router, TanStack Query and hooks/context rather than Redux; confirm exact shipped libraries before listing them in the final README. Refresh authoritative state after mutations, expose loading/empty/error states and avoid optimistic inventory changes or blind retries of uncertain writes.

**Reasoning and consequences:** Fits the mandatory frontend and avoids an additional frontend application server. Static hosting is straightforward. Client-side rendering needs route fallback and deliberate loading/accessibility behavior. Server state may become stale between reads; database correctness is still required. Smart polling is pending and must not be described as shipped.

## ADR-013 — Counterfoil visual identity and accessibility

**Status:** Adopted; clickable logo improvement pending.

**Context:** The assignment explicitly values creativity and user experience, but generic dashboard decoration would distract from ticket discovery and booking.

**Alternatives:** Generic component-template dashboard, visually rich animated UI, focused printed-ticket-inspired identity.

**Decision:** Use the Counterfoil visual direction developed through the UI brainstorming and Codex frontend work: Bricolage Grotesque and IBM Plex Mono typography, a beige/vermilion editorial palette, AmbientPaper, ticket geometry, reservation interactions and an administrator ledger. Preserve semantic controls, keyboard interaction, responsive layout and reduced-motion behavior.

**Reasoning and consequences:** The design reinforces the ticketing domain without adding irrelevant features. Custom visual treatment requires more care around loading states, contrast, focus and responsive geometry. Stage 4 reported keyboard/dialog checks and zero axe violations on sampled screens; this is not WCAG certification. Original design is the owner's reported direction; verify asset provenance and exact UI research sources if publishing credits.

## ADR-014 — Meaningful tests and isolated verification

**Status:** Adopted.

**Context:** Mocked database calls cannot prove real constraints, rollback or lock behavior. Integration suites must not damage development or hosted data.

**Alternatives:** Unit tests only; API tests with mocked repositories; real PostgreSQL integration combined with focused unit, HTTP and frontend tests.

**Decision:** Use Vitest, Supertest, React Testing Library and real PostgreSQL integration tests with isolated test configuration. Exercise validation, permissions, persistence, inventory and concurrent behavior; preserve genuine RED results. Add reproducible CI checks for both packages.

**Reasoning and consequences:** More representative tests cost setup and execution time. Test isolation and deliberate concurrency scheduling matter more than raw test count. Stage 4: 361 tests and 90.76% overall line coverage; Stage 5A: 378 tests; split deployment: 390 tests (93 backend unit/HTTP, 201 PostgreSQL integration, 96 frontend). The latest coverage refresh and final CI run remain to be verified. See the journal and test report for checkpoint details.

## ADR-015 — Performance and failure handling without speculative infrastructure

**Status:** Adopted; smart polling pending.

**Context:** Users need responsive browsing and useful feedback when the network is slow, seats change or the free backend sleeps.

**Alternatives:** Redis cache, queues and WebSockets; repeated immediate retries; ordinary refetching and stable loading states.

**Decision:** Prefer database-backed reads and deliberate refresh/invalidation, stable layout skeletons, bounded resources and sanitized failure responses. Reconcile uncertain booking outcomes before retrying; do not claim exactly-once network delivery. Avoid extra infrastructure until a measured requirement exists.

**Reasoning and consequences:** This limits operational complexity and protects inventory integrity. Local Lighthouse measurements identified layout shifts and informed Stage 5A changes. Those lab results exclude hosted latency and cold starts. Free-tier backend availability is not guaranteed. Confirm exact query timeout/pool settings from source and do not claim load-test results, idempotency support or high availability without evidence.

## ADR-016 — Production hosting and PostgreSQL provider

**Status:** Adopted; production deployment reported complete.

**Context:** The project owner wanted an accessible demo with minimal infrastructure cost, conventional Node compatibility and a PostgreSQL database suitable for transactions.

**Alternatives:** Supabase versus Neon; full Cloudflare Workers backend; same-origin Render hosting; Cloudflare Pages frontend with Render backend and Neon.

**Decision:** Use Cloudflare Pages for static React hosting, Render Free for the Express API and Neon Free for PostgreSQL. Keep conventional Node execution for Argon2 and `pg`. Use an independently configured direct migration URL and a pooled application URL with verified TLS. Run production migrations manually instead of requiring a paid pre-deploy feature. Automatic Render deployment is disabled in the recovered Blueprint.

**Reasoning and consequences:** The earlier design preferred Neon for its on-demand compute wake-up behavior rather than a free database project requiring manual restoration after inactivity. Provider limits can change; these are historical decision factors, not current pricing guarantees. The Stage 5A paid Starter blueprint was replaced to meet the free-tier target. Static delivery is independent of backend cold starts, but API requests still depend on Render and Neon. Multiple services require coordinated deployments, secrets and schema-compatible rollback. No production SLA is claimed.

## ADR-017 — Same-origin Pages Functions reverse proxy

**Status:** Adopted; local split-deployment checks passed; hosted checks require final evidence.

**Context:** Serving frontend and API from different public origins complicates cookies, CSRF and CORS. A public Render origin also permits proxy bypass unless explicitly protected.

**Alternatives:** Cross-origin browser requests with CORS and cross-site cookies; Express serving SPA and API together; Pages Functions forwarding only API traffic.

**Decision:** The browser uses the Pages origin for static assets and relative `/api` calls. The Function at `frontend/functions/api/[[path]].ts` forwards `/api` and `/api/*` to Render. Static assets remain on Pages via the routing configuration. The Function replaces proxy authentication/client-IP headers with a server-only shared secret and Cloudflare-attested client address. Express validates the secret before trusting the address, rejects direct application API access and keeps `/api/health` public for liveness. The Function makes one upstream request and blocks redirects. API responses must not be cached. Origin and CSRF checks remain enforced by Express.

```text
Browser / Postman
        |
        | HTTPS, public Pages origin
        v
Cloudflare Pages
  |-- React static assets
  `-- /api/* -> Pages Function -> Render Express -> Neon PostgreSQL
```

**Reasoning and consequences:** Browser cookies remain host-only on the Pages domain without a cross-origin authentication model. The proxy adds another trust boundary, secret rotation requirement and possible transport failure. Missing/invalid proxy credentials must fail closed. Do not expose the shared secret in Vite variables or client bundles. Caller-supplied forwarded headers must not determine throttling identity. A lost response does not prove the backend write failed.

**Verification:** Local tests exercised the Function handler through a real Express listener and disposable PostgreSQL; Wrangler local build/routing checks passed. The recovered production instructions require hosted verification of direct-origin rejection, secure cookies, CSRF, bearer access, no-store responses and rate limiting. Production deployment is reported complete, but the results of those hosted checks were not supplied in the retrieved evidence.

**Fallback:** Express can serve the compiled SPA when proxy mode is intentionally disabled. Do not roll back to an unprotected API build while split hosting is active. Host changes invalidate the existing host-only browser session; database rollback needs separate planning.

## ADR-018 — AI-assisted development and provenance

**Status:** Adopted workflow; submission compliance unresolved.

**Context:** The PDF encourages AI assistance but mandates co-authorship and complete unedited conversation records. AI recommendations can contain technical mistakes.

**Alternatives:** Accept agent output as final; manually implement everything; controlled AI-assisted development with human decisions and executable verification.

**Decision:** Use ChatGPT for planning/learning/review, Claude and OpenCode for design critiques, and Codex for implementation/test assistance. Preserve native transcripts or permitted share links; allow only credential, personal-information and local-path redactions. Record actual AI contributors. Preserve genuine history rather than manufacturing compliant-looking commits.

**Reasoning and consequences:** AI accelerates repetitive tasks and exposes alternatives, but neither an AI review nor an AI-generated test count independently proves correctness. The prescribed email produced an apparent GitHub identity collision; alternative formats and missing/incorrect trailers were flagged in Stage 4. Exact assessment acceptance is unconfirmed. See the journal for the observed counts and outstanding authorship check. These records do not replace `prompts/` or the mandatory My AI Usage README section.

## Review checklist before submission

- Reconcile ADR-005 through ADR-011 with actual migration, transaction, auth and validation code; confirm lifecycle and numeric bounds.
- Confirm shipped frontend dependencies, session expiry, asset attribution and final polling/logo behavior.
- Attach final test/coverage revision, hosted smoke evidence and security assessment when available.
- Audit the complete Git history and native AI exports; document deviations rather than silently claiming compliance.

## Source basis

Official Incubyte assessment (pages 1–4); initial engineering design; Claude and OpenCode design reviews; project brainstorming and PostgreSQL help conversations; recovered INT Prep development context; browser-auth proposal and subsequent implementation report; Stage 4 audit; Stage 5A hardening report; production deployment instructions and Render Blueprint; project owner's current status. These records are retrospective summaries, not original transcripts. The current repository and live service were not independently tested in this documentation pass.

## Verification addendum · 13 December 2026

The [current test report](test-report.md) supersedes earlier counts for this working tree. [Hosted evidence](production.md) covers public liveness and anonymous session handling. The [security review](security-report.md) records remaining checks. The category correction preserves free-text storage and the existing case-insensitive search contract. No deployment architecture or token lifetime changed.
