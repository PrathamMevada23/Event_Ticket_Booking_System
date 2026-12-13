# Counterfoil test report

## Final local verification · 13 December 2026

**400 of 400 passed** on base `9bd9936` plus the working-tree category correction. This includes the supplied 399-case baseline and one new frontend regression. Node 22.23.2 and Vitest 4.1.12 used existing dependencies. Both packages passed `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run build`. Both npm audits returned zero advisories. [GitHub Actions](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/actions/runs/49104102106) succeeded on the base commit. Local changes have no CI result.

| Scope | Tests | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backend unit | 57 | 12.77% | 27.15% | 5.93% | 13.05% |
| Backend HTTP | 36 | 16.78% | 8.30% | 11.01% | 16.97% |
| Backend integration | 202 | 77.55% | 57.50% | 88.98% | 77.79% |
| Backend union | 295 | 90.14% | 83.70% | 96.61% | 90.48% |
| Frontend | 105 | 89.76% | 86.48% | 93.62% | 91.77% |
| Combined | 400 | 89.91% | 85.78% | 94.72% | 91.24% |

The four V8 JSON maps were merged with `istanbul-lib-coverage` by file and location using the procedure below. Totals across 32 backend and 23 frontend source files were 1,266/1,408 statements, 1,062/1,238 branches, 305/322 functions and 1,199/1,314 lines. The Pages Function ran in tests outside these src globs. An initial duplicate reportsDirectory argument stopped Vitest before execution. The successful backend runs used the package scripts' output directories. The frontend temporarily linked the matching backend coverage provider and the link was removed afterwards.

See [security review and red/green evidence](security-report.md), [local workload](performance-report.md) and [hosted checks](production.md). Earlier browser and Lighthouse results below were not rerun.

## Historical Stage 4 results

See [Stage 5A](production.md) for the subsequent hardening checks. The figures below document Stage 4.

On 13 December 2026, **361 of 361 tests passed** on a clean export of `3b3eb41`. This covers the application code at Stage 3B GREEN. The Stage 4 edits concern documentation and screenshots only.

## Verification

Node.js 22.23.2, npm 12.2.3, Vitest 4.1.12 and PostgreSQL 16.16. Both lockfiles installed with `npm ci` in separate package directories. npm warned about blocked install scripts for esbuild, fsevents and backend argon2. The local binaries worked, including password hashing. Both packages passed type checking, ESLint, Prettier and production builds. Rebuilding on the same machine produced matching SHA-256 manifests for all 60 backend and 7 frontend output files.

Backend `npm test` ran 81 cases. The separate integration command ran 196. Frontend `npm test` ran 84. Coverage reruns and browser scenarios do not add to the total. See the [setup and test commands](../README.md#test-and-check).

The integration suite used the guarded local test database. Browser runs migrated fresh random schemas and dropped them after use. A second migration applied zero files. The development seed function created one administrator and three events on the first call and added nothing on the second. This exercised the underlying functions without targeting the development database.

## Coverage

| Scope | Tests | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backend unit | 53 | 12.05% | 24.79% | 5.66% | 12.23% |
| Backend HTTP | 28 | 12.88% | 6.09% | 7.54% | 13.08% |
| Backend PostgreSQL integration | 196 | 79.62% | 63.00% | 90.56% | 79.53% |
| Backend union | 277 | 89.18% | 83.73% | 96.22% | 89.24% |
| Frontend | 84 | 89.67% | 85.85% | 95.13% | 91.81% |
| Combined | 361 | 89.49% | 85.36% | 95.53% | 90.76% |

Vitest V8 included all 30 backend TypeScript and 22 frontend TypeScript/TSX files. Every backend row uses the whole backend as its denominator. The unit and HTTP suites cover focused subsets. Most service logic runs against real PostgreSQL. CSS, SQL and browser exercises are outside these counters.

For reproduction in a disposable checkout, run the three backend coverage commands with the additional arguments `-- --coverage.reporter=json`. Make the matching backend `@vitest/coverage-v8` provider available to the frontend in that checkout. Run `npm test -- --coverage --coverage.provider=v8 --coverage.include='src/**/*.{ts,tsx}' --coverage.reporter=json` there. Merge each raw `coverage-final.json` once by file and source location with `istanbul-lib-coverage`. Use the three backend maps plus the frontend map for the combined result. No repository dependency change is required for the application.

The combined map covered 1,124/1,256 statements, 916/1,073 branches, 278/291 functions and 1,062/1,170 lines. The server entry point, migration and seed CLI wrappers and React main entry point have no suite line coverage.

## Assessment traceability

All routes below use the `/api` prefix. [API details](api.md) include the two browser extensions. The backend uses Express, TypeScript and PostgreSQL. The SPA uses HTML, CSS, Tailwind and React.

| Required behaviour | Implementation and evidence |
| --- | --- |
| POST auth/register and auth/login | Argon2id, customer-only registration and signed JWTs. Integration tests in `auth-register`, `auth-login` and `browser-session`. UI tests in `session` and `persistence` cover automatic sign-in, fallback, refresh, logout and identity changes. |
| POST events, PUT and DELETE events/:id | Administrator checks, UUIDs, unique normalized codes and all required fields. `events-api` and schema tests cover duplicates on create and update. Browser tests exercised successful edits and deletion, blocked rescheduling and deletion after booking. |
| GET events and events/search | Upcoming events with exact inventory, including sold-out events. `events-api` and customer programme tests cover name, venue, category, both date bounds and both price bounds. Browser exercise combined all seven filters. |
| POST events/:id/book | Positive whole quantities, sufficient seats and future event required. `bookings-api` covers invalid input, races and rollback. EventTicket disables started and sold-out bookings. The reservation dialog handles quantity, price and availability changes. |
| POST events/:id/add-seats | Admin only. Increases capacity and availability together. `events-api` and admin UI tests cover validation and inventory. A concurrent browser run verified capacity 205, reserved 161 and available 44 after adding five seats and reserving three. |
| GET bookings/me | Owner-only records with event, quantity, stored total, booking time and status. Schema and booking tests verify persistence. Archive tests cover historical prices and fallback to event ID when the event is no longer upcoming. |
| POST bookings/:id/cancel | Owner only, before start, exactly once. The transaction retains cancelled history and returns seats. Booking tests cover races and rejection. Browser runs cancelled both customer and administrator bookings. |
| Customer and admin SPA | Authentication forms, event list and filters, quantity picker, My Bookings, eligible cancellation and admin forms ran against Express. Administrators retain customer access. See [screenshots](../README.md#counterfoil-in-use). |

## Browser measurements

Chromium 145.0.7632.6 used the production bundle on loopback. Customer widths included 360, 390, 768, 1024 and 1440 px. Admin checks included 360, 390, 768, 1280, 1440 and 1920 px. No horizontal page overflow was observed in the sampled layouts. Enter opened booking, reverse Tab stayed inside and Escape returned focus. Reduced motion suppressed the issuance stamp animation. Lost responses were reconciled without repeating writes. A short-lived test JWT exercised expiry without changing the one-hour application lifetime.

Three complete Lighthouse 12.8.2 mobile runs used a local browser profile with storage reset disabled. Protected pages returned successful session and event requests with three seeded events. Values below are medians with full observed ranges where variable. One additional diagnostic sequence interrupted by a simultaneous rebuild was discarded and rerun.

| Screen | Performance | Accessibility | Best practices | LCP | CLS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sign in | 100 | 100 | 96 | 1.20 s | 0 |
| Events | 100 (81–100) | 100 | 100 | 1.20 s | 0.023 (0.023–0.425) |
| Box Office | 100 (77–100) | 100 | 100 | 1.20 s | 0.051 (0.051–0.689) |

The anonymous session check returned the expected 401, flagged as a console error. Authenticated layout shifts varied as content loaded. Diagnostics identified the main area and footer. These local measurements do not predict hosted latency. axe found no violations on the three screens or the reservation dialog. This is a sample, not WCAG certification. Playwright Firefox and WebKit executables were absent. Screen-reader testing and hosted TLS checks remain open.
