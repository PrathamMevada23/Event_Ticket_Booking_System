# Backend readiness report

Verified locally on December 12, 2026 with Node.js 22.23.2, npm 12.2.3, Vitest 4.1.12, Docker Compose 5.1.4, and PostgreSQL 16.16. The backend is ready for local frontend integration. The assessment's frontend and final submission remain separate milestones.

## Assessment coverage

| Assessment area                           | Implementation and verification                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registration and login (2 routes)         | Express and PostgreSQL handle registration and Argon2id login. A one-hour JWT protects the event and booking API. Integration tests cover normalization, duplicate registration, and administrator self-registration rejection.                                                                                                              |
| Event management and inventory (6 routes) | Authenticated list and search cover upcoming events, name, venue, category, dates, and prices. Admin-only creation, update, deletion, and seat addition enforce required fields and unique codes. Tests cover literal filters, price bounds, role checks, and protection of history.                                                         |
| Booking and cancellation (3 routes)       | Positive integer quantities, seat availability and the event start time are checked. Booking records keep the owner, event, quantity, time, status, and exact price snapshot. My Bookings is owner-scoped. Cancellation restores inventory once. Tests exercise wrong-ownership denial, past-event restrictions, and both returned statuses. |
| Fresh setup and workflow evidence         | The compiled API smoke exercised every assessment route. A fresh PostgreSQL instance applied the four versioned migrations, with zero pending on the second run. The seed CLI created one administrator and three upcoming events, then inserted zero rows on rerun.                                                                         |

The comparison follows the Core Requirements in _Event Ticket Booking System Incubyte Assessment.pdf_.

## Coverage by test scope

All percentages come from V8 reports using the same 29 backend TypeScript files under `backend/src/`, including uncovered entry points and CLI files. Each row measures its own suite. Startup and CLI behavior were also exercised by compiled-server and command-line smoke checks.

| Suite                                           | Passed |       Statements |         Branches |      Functions |            Lines |
| ----------------------------------------------- | -----: | ---------------: | ---------------: | -------------: | ---------------: |
| Unit only, configuration and seed guards        |     46 |  11.88% (51/429) |  24.24% (48/198) |   5.31% (5/94) |  12.08% (51/422) |
| HTTP only, isolated middleware and liveness     |     28 |  13.28% (57/429) |   5.05% (10/198) |   8.51% (8/94) |  13.50% (57/422) |
| Integration, Express routes and real PostgreSQL |    179 | 78.08% (335/429) | 60.60% (120/198) | 90.42% (85/94) | 77.96% (329/422) |

Run the following from `backend/`. Reports are written to the corresponding `coverage/unit`, `coverage/http`, and `coverage/integration` directories as HTML and JSON summaries.

```sh
npm run test:coverage:unit
npm run test:coverage:http
npm run test:coverage:integration
```

The project passed **253 backend tests**. `npm test` ran the 74 unit and HTTP tests together, and the integration coverage command ran the 179 database tests on a disposable PostgreSQL instance. The frontend shell's single test passed. Both packages passed `typecheck`, `lint`, `format:check`, and `build`. The seed tests covered configuration, Argon2id hashing, preservation on rerun, and refusal to promote an existing customer.

## Transaction and security review

- **Transactions.** Booking, cancellation, rescheduling, deletion, and seat addition coordinate on the event row. Booking and cancellation use one checked-out client at READ COMMITTED. The event start check runs in a separate database-clock statement after lock acquisition. A cancellation identifies the event using the owner, locks the event before the booking, and rechecks the owned booking and status under lock. Inventory and booking changes commit together. A deferred-constraint test forced commit to fail and verified that both changes rolled back.
- **Races and invariants.** The separate-connection tests covered bookings competing for the last seats, concurrent cancellation, and booking races with cancellation, seat addition, repricing, rescheduling, and deletion. They check that capacity equals available seats plus confirmed ticket quantities. Tests also hold the event lock until the start time passes and verify rejection for both mutations.
- **Input and SQL.** Zod validates IDs, request fields, dates, price ranges, and quantities. Repositories bind request values as PostgreSQL parameters. The search tests verify binding for quoted text and literal wildcard matching. Booking totals use exact integer arithmetic and remain decimal strings at the HTTP boundary. [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
- **Authentication and errors.** Passwords use Argon2id, login verifies a dummy hash for unknown accounts, and protected routes check token signature, issuer, audience, expiration, and required claims. Admin writes require the admin role. Booking reads and cancellation filter by the authenticated user's ID. JSON parser errors and unexpected handler failures produce generic responses. Returned user and booking fields omit credential material and database internals. [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## Integration boundaries

The booking API returns full owner history and the event ID for each record. Upcoming event reads can supply details for matching IDs. Started events require an ID-based display fallback under the current contract. Mutation retries require reconciling the current API state after an uncertain response. An inventory invariant spanning events and bookings is enforced by the API transaction paths, so direct SQL writes need to honor the same contract.

Deployment hardening remains outside this local readiness check. The session model uses a one-hour bearer token and re-login on expiry. Rate limiting, token revocation, and production TLS or proxy verification were outside the checks performed.

See the [frontend integration contract](api.md) and [local setup and seed instructions](../README.md).
