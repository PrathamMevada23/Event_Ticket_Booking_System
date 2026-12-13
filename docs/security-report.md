# Counterfoil security and reliability review

13 December 2026 · working tree based on `9bd9936` · [test evidence](test-report.md) · [performance evidence](performance-report.md)

**Decision.** The local regression gate passed. No Critical or High finding was confirmed in the checks performed. One Low usability defect was reproduced and corrected locally. Hosted authenticated workflows and the deployed revision remain unverified. This is a bounded defensive review without certification or a full penetration test.

## Scope and trust boundaries

| Boundary and entry points | Assets and potential misuse | Controls examined |
| --- | --- | --- |
| Browser or bearer client → Pages, login, registration and session routes | Passwords, signed identities, roles, account switching, unwanted writes | Customer registration, password hashing, token checks, Origin, account marker, cookie scope, throttling and cache policy |
| Pages Function → Render API | Proxy credential, client address, private headers, response integrity | API-only routing, configured HTTPS authority, explicit header lists, one upstream call, redirect rejection and secret verification |
| Express → PostgreSQL | Ownership, inventory, prices, history, conflicting transactions | Strict inputs, bound parameters, owner predicates, constraints, event-first locking and rollback |
| Build and deployment → public artifacts | Secrets, dependency integrity and configuration drift | Manifest review, npm audit, tracked text scan, builds and CI status |

## Evidence and control mapping

The references below group selected controls from the [OWASP Top 10 2025](https://owasp.org/Top10/2025/), [API Top 10 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) and [ASVS 5](https://owasp.org/www-project-application-security-verification-standard/). These are topic mappings. The checks do not establish an ASVS level.

| Topics | Local evidence and result |
| --- | --- |
| A01, API1/3/5, ASVS V8 authorization | Passed registration, role, unauthenticated access and owner-isolation regressions. Strict credentials in `backend/src/features/auth/auth-request.ts`, four admin gates in `features/events/events.route.ts:71–101` under backend/src, owner lookup and lock in `features/bookings/bookings.service.ts`. See auth-register, events-api, bookings-api and browser-session integration suites. |
| A07, API2, ASVS V6/7/9 identity | `backend/src/features/auth/auth-token.ts` pins HS256, issuer, audience and required identity/time claims. HTTP auth-middleware tests (lines 90–129) and browser-session tests covered malformed, tampered and expired credentials, explicit bearer precedence, duplicate cookies, logout and Origin rules. HTTPS policy uses a host-only Secure, HttpOnly, Strict cookie at root. Persistence and revalidation tests covered account change and invalidated reads separately. |
| A05, API3, ASVS V1/2 validation | `backend/src/http/json-body.ts` maps parser errors to fixed responses. Event and booking schemas constrain UUIDs, integer ranges and fields. Event search binds values and escapes literal patterns. Events-api and bookings-api passed filter, malformed input and quantity cases. Source search found no direct HTML insertion or eval in frontend/src. This does not demonstrate complete injection or XSS resistance. |
| A02, API7/8/10, ASVS V4/12/13 configuration | `frontend/public/_routes.json`, `frontend/functions/api/[[path]].ts`, `backend/src/http/edge-proxy.ts` and `render.yaml` reviewed. Proxy, pages-proxy and throttle tests passed local routing, forwarding and boundary checks. The production DB configuration requires verify-full. Actual provider settings were outside the review. |
| API4/6, ASVS V2 business rules | Throttle tests exercised 60 login and 30 registration requests per minute and ten failed logins per network and normalized email per ten minutes. Bookings-api lines 269 and 496–690 and events-api line 561 cover rollback, competing sales, cancellation, price, timing, deletion, rescheduling and seat addition. Database constraints in migrations 003 and 004 supplement the service checks. |
| A10, ASVS V16 errors | Lost-response tests in customer/reservation and customer/recovery passed without replaying mutations. Polling backoff and price reconfirmation passed in revalidation. Error responses and public liveness were sampled. Logging and alert delivery were outside scope. |

## F-01 · Low · Duplicate category choices · Fixed locally

Functional classification under ASVS V2 business rules. No security impact demonstrated. In `frontend/src/features/events/Programme.tsx:82–91` the previous Set compared raw labels while `backend/src/features/events/events.repository.ts:35` matches lowercased categories. Two upcoming events labelled Concert and concert produced two choices for the same filter.

Run `npm test -- tests/customer/programme.test.tsx` in frontend. The new fixture at line 80 returned two options before the fix, with 1 failure and 3 passes. The dropdown now keys labels by lowercase text, preferring the selected spelling and otherwise the first label. The four focused tests and all 105 frontend tests passed. Stored values are unchanged. Locale-specific JavaScript and database case mappings were not exhaustively compared. Deployment remains pending.

## Tooling and residual risk

- Source inspection, Vitest, Supertest, local PostgreSQL, the loopback workload and HTTPS GETs supplied the evidence. Daybreak was unavailable. No offensive discovery, credential attacks or exploit development were performed.
- Both package directories returned zero reported advisories from `npm audit --json` including development dependencies. This is a point-in-time dependency check (A03).
- A local pattern scan of 172 text files among 185 tracked paths checked private-key markers, common provider tokens, JWTs, hosted database URLs and long JWT/proxy secret assignments. Matches were test fixtures, example URLs, documentation tokens and long opaque transcript metadata. No active credential was confirmed. Values were neither printed nor tested. Binary attachments, ignored files, untracked drafts and historical Git objects were excluded. Review the [AI inventory](ai-inventory.md) before sharing history.
- No exhaustive Unicode, prototype pollution, content-type, browser injection or combined cross-tab race matrix ran. The one-hour JWT remains valid until expiry even after browser logout clears the cookie. Rate limits are process-local. Uncertain writes require reconciliation before a manual retry.
- [Production evidence](production.md) covers four ordinary GETs only. Hosted role enforcement, signed-in cookies, direct API restrictions, migrations, provider TLS settings, rate limits and full CRUD remain open. No external tester record was inspected or changed.
