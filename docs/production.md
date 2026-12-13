# Counterfoil production setup and Stage 5A checks

## Before provisioning

The [Blueprint](../render.yaml) describes one [Render web service](https://render.com/docs/web-services) at the repository root. It selects the **paid Starter plan** for the pre-deploy migration step. Automatic deployments after provisioning are disabled. Applying the Blueprint would provision a service and start its first deployment. No infrastructure was provisioned during these checks.

1. Prepare a dedicated Neon database. Supply `DATABASE_URL` with the [pooled hostname](https://neon.com/docs/connect/connection-pooling) for the application and `MIGRATION_DATABASE_URL` with the direct hostname for migrations against the same database. Both URLs must have exactly one `sslmode=verify-full`, with no `ssl` override. Percent-encode credentials. Restrict database permissions and never use the development or test database. The app pool allows ten connections per process.
2. Supply `APP_ORIGIN` as the exact final HTTPS origin without a trailing slash or path. Keep the generated `JWT_SECRET` stable across restarts and replicas, at least 32 bytes. Rotation invalidates existing tokens. Keep secrets out of Git, logs and Vite variables. Do not supply test or seed settings.
3. Confirm the ingress topology **before enabling proxy trust**. Set `TRUST_PROXY_HOPS` to 0 for direct traffic or a verified fixed count from 1 to 3. One trusted edge immediately in front of Express means 1 only if it reliably supplies the client address and there is no shorter network path. Never infer the count from a client header. Check the [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies.html). Zero behind a proxy can group users under the edge address. Too much trust allows spoofing. Require the same trusted path for all traffic and verify distinct client addresses in staging.
4. Build both packages with Node 22 and dev dependencies as in the Blueprint. Back up the target and review pending SQL. Run the pre-deploy command once per release before starting the new version. For a plan without pre-deploy commands, run it separately from a trusted environment with production variables. Never seed production. The Blueprint makes both database URLs available to the service. Use an external migration step and omit the direct URL from runtime if separate privileged credentials are required.
5. Render supplies `PORT`. Production defaults to `HOST=0.0.0.0`, local development to `127.0.0.1:3000`. Terminate TLS at the edge, enforce HTTPS and preserve Origin, Cookie, Set-Cookie and X-Counterfoil. Keep CORS closed. Do not cache private responses. Only known browser routes serve the app shell. Missing API paths stay JSON errors.
6. Verify `/api/health` for process liveness, then verify a database-backed request, secure cookie login, refresh on a filtered Events URL, logout, and [429 behavior](api.md) in staging. Health alone does not verify database connectivity. Counters are local to one process and reset on restart. Check shared-network impact before scaling. A distributed limit would require an edge policy or shared store.

## Local verification

A fresh source copy with both locked installs passed **378 tests** (93 backend unit and HTTP, 199 PostgreSQL integration, 86 frontend), both type checks, lint, formatting checks and production builds. These include 17 additional cases. The [Stage 4 report](test-report.md) retains historical coverage. Coverage was not measured again. Both YAML files parsed locally. Hosted Actions and Render validation remain outstanding.

The compiled production entry point ran on an ephemeral loopback port with a dummy database URL. Direct navigation, the emitted JS asset, health, missing API and asset paths and an anonymous session response all returned the expected status and content type. This smoke check did not contact Neon. Browser journeys used the compiled client and Express with disposable local PostgreSQL 16 schemas.

Chromium 145 and WebKit 26.5 passed authentication, customer and administrator journeys, including expiry, account isolation, conflict recovery, cancellation, concurrent inventory changes and restricted actions. Firefox timed out at launch in both headless and headed attempts. No Firefox result is claimed.

### Lighthouse 12.8.2 mobile

Three runs per page on loopback. Each cell gives **median / worst**. Higher scores are better. Lower LCP and CLS are better. These are lab measurements with seeded events, excluding hosting latency and cold starts.

| Page       | Performance | Accessibility | Best practices | LCP (ms)          | CLS   |
| ---------- | ----------- | ------------- | -------------- | ----------------- | ----- |
| Login      | 100 / 100   | 100 / 100     | 96 / 96        | 1204.19 / 1204.55 | 0 / 0 |
| Box Office | 100 / 100   | 100 / 100     | 100 / 100      | 1203.94 / 1204.21 | 0 / 0 |
| Events     | 100 / 100   | 100 / 100     | 100 / 100      | 1202.48 / 1203.10 | 0 / 0 |

The anonymous session check returns an expected HTTP 401 which Lighthouse flags as a console error. A separate Chromium check delayed API requests by 350 ms on authenticated Events, My Bookings and Box Office reloads at 390 and 1440 px. The largest observed shift score fell from about 0.085 to zero.
