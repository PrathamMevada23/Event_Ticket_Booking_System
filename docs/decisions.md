# Architecture decisions

## Phase 0 foundation

- Use independent npm packages and lockfiles for the Express API and Vite frontend. The packages share an HTTP contract. Each can be installed, tested, and built on its own.
- Express application construction and process startup live in separate files. Supertest can exercise the real routes without booting the server entry point or reserving the development port.
- Keep browser API paths relative to the site. Vite forwards `/api` during development. The original Express static hosting plan remains a fallback. The [split deployment decision](design-decisions.md) uses Cloudflare Pages and its API Function, Render Express and Neon.
- Use two local PostgreSQL services. Development data persists in a named volume. The test service has separate credentials, a dedicated database and ephemeral storage. Its integration files run one at a time so future setup and cleanup can share the database while tests can still issue concurrent requests.
- As behavior is approved, organize the modular monolith around authentication, events, and bookings. Separate HTTP handling, business rules, and SQL where there is a concrete boundary to test. Introduce modules and dependencies when a behavior needs them.

## Approved direction for specification

- PostgreSQL is authoritative for ticket inventory. Keep capacity and available seats consistent, use database constraints for integrity, and retain booking history.
- Use short transactions for booking and cancellation. At READ COMMITTED, acquire row locks in a consistent event-first order and check time eligibility against the database clock after acquiring the lock.
- Use those transactions to prevent overselling and double cancellation and ensure errors leave inventory and bookings consistent. Require explicit handling of uncertain mutation outcomes before any retry.
- Store money in integer minor units and preserve the price paid at booking time.
- Enforce role-based authorization and ownership on the backend. Bound database connections and configure appropriate timeouts.
- Preserve the assessment's mandatory endpoints. Take any additional business restrictions to specification review.

The schema, API contracts, event lifecycle, token storage, validation limits, and possible idempotency rules require specification approval.
