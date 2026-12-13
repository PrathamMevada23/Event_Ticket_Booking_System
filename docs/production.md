# Counterfoil production deployment

Cloudflare Pages serves the React build. Pages Functions forward only `/api` and `/api/*` to the Render Free Express service. Render connects to Neon Free. Browser requests stay relative to the Pages domain, so the host-only `__Host-counterfoil` cookie belongs to that domain and retains `Secure`, `HttpOnly`, `SameSite=Strict` and `Path=/`. Express still validates the original Origin and `X-Counterfoil`. Postman and other bearer clients use the same public Pages API URL.

## 1. Create the production database and migrate it manually

Create a dedicated [Neon Free database](https://neon.com/docs/introduction/plans). Use a direct connection with migration privileges and a pooled connection for the app. Both must use exactly one `sslmode=verify-full` and no `ssl` override. Preserve `channel_binding=require` if supplied. Confirm that both connections point to the same dedicated database. Never run the development seed against production. See [Neon connection pooling](https://neon.com/docs/connect/connection-pooling).

From the repository root, in Bash or zsh, build and run the migration command. Paste the direct URL at the hidden prompt. It is passed only to the migration process.

```sh
cd backend
npm ci --include=dev
npm run build
printf 'Neon direct database URL: '
IFS= read -r -s MIGRATION_DATABASE_URL
printf '\n'
NODE_ENV=production DATABASE_URL="$MIGRATION_DATABASE_URL" node dist/database/migrate-cli.js
unset MIGRATION_DATABASE_URL
```

Review pending SQL and confirm the migration exits successfully before deploying. Keep the direct URL out of Render and Cloudflare. Take a backup or confirm an available Neon restore point before future schema changes.

## 2. Configure Render

Use the repository [Blueprint](../render.yaml) or create a **Free Web Service** in Render. Applying a Blueprint creates the service and starts its first deploy. Set these values before starting it. [Render Blueprint reference](https://render.com/docs/blueprint-spec).

| Setting                    | Value                                                    |
| -------------------------- | -------------------------------------------------------- |
| Root directory             | `backend`                                                |
| Runtime and instance       | Node, Free                                               |
| Build command              | `npm ci --include=dev && npm run build`                  |
| Start command              | `node dist/server.js`                                    |
| Health check               | `/api/health`                                            |
| Automatic deploys          | Off                                                      |
| `NODE_VERSION`             | `22.23.2`                                                |
| `NODE_ENV`, `HOST`         | `production`, `0.0.0.0`                                  |
| `PORT`                     | Render-assigned                                          |
| `APP_ORIGIN`               | Exact final Pages HTTPS origin without a trailing slash  |
| `JWT_SECRET`               | Stable signing secret of at least 32 bytes               |
| `DATABASE_URL`             | Neon pooled URL                                          |
| `TRUST_PROXY_HOPS`         | `0`                                                      |
| `COUNTERFOIL_PROXY_SECRET` | Output of `openssl rand -hex 32`, shared only with Pages |

When the proxy secret is set, Express serves the API only. The origin rejects direct calls to application API endpoints, including direct bearer calls. The Render health check stays public and measures process liveness. Use the Pages address for all database-backed checks.

## 3. Configure Cloudflare Pages

Reserve the project's final hostname so you can configure `APP_ORIGIN` on Render. In **Workers & Pages → Create → Pages**, connect the repository, select the intended production branch, and set the following Git build configuration. Configure production bindings in **Settings → Variables and Secrets** before deploying the release. [Pages builds](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Functions bindings](https://developers.cloudflare.com/pages/functions/bindings/).

| Setting                                                  | Value                                                     |
| -------------------------------------------------------- | --------------------------------------------------------- |
| Root directory                                           | `frontend`                                                |
| Build command                                            | `npm ci --include=dev && npm run build`                   |
| Build output directory                                   | `dist`                                                    |
| `NODE_VERSION` (build variable)                          | `22.23.2`                                                 |
| `RENDER_ORIGIN` (production text binding)                | `https://<service>.onrender.com` without a trailing slash |
| `COUNTERFOIL_PROXY_SECRET` (encrypted production secret) | Same value as Render                                      |

Keep the proxy secret out of all `VITE_*` variables. Leave production API bindings out of preview builds. To run a preview against an API, use a separate Render service, database, secret and exact preview origin. Disable automatic deployments if publishing manually.

The Function lives under the Pages project root at `frontend/functions/api/[[path]].ts`. Vite copies `public/_routes.json` into `dist` to keep HTML, fonts and static bundles on Pages' CDN. Pages serves SPA routes when there is no top-level `404.html`. On a custom domain, bypass the cache for `/api` and `/api/*` and avoid redirect or header-transform rules on those paths. Set Functions failure mode to fail closed. [Pages Functions routing](https://developers.cloudflare.com/pages/functions/routing/) · [Pages serving behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/).

## 4. Verify the deployed pair before sharing it

1. Check the direct Render `/api/health` and expect 200. A direct call to Render `/api/events` must return 403. A call through Pages must follow ordinary application authentication.
2. Visit Pages, sign in, and confirm `Set-Cookie` includes the attributes above and omits `Domain`. Reload a filtered Events deep link, make a booking on an approved test event, cancel it, then sign out and confirm the cookie is cleared. Verify browser writes with a mismatched Origin or missing CSRF header return 403. Verify a bearer client through Pages.
3. Check API responses for `Cache-Control: no-store` and successful static asset loads outside Functions. Check that authentication throttling returns 429 and `Retry-After`. Use a test account and controlled IP for that check.
4. Confirm that separate client networks get separate limits. The Function replaces proxy-authentication headers with its secret and the Cloudflare-provided `CF-Connecting-IP`. Leave Pseudo IPv4 **Overwrite Headers** off and preserve `CF-Connecting-IP`. Express uses the attested address for the existing IP limits only after verifying the secret. A missing or invalid IP fails closed on protected routes. Forwarded headers from callers play no role. Keep same-zone Workers that can set request headers under trusted control. [Cloudflare client-IP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-connecting-ip).

The Function sends one upstream request and blocks upstream redirects. A transport failure does not establish whether a write was applied. Reconcile bookings or inventory before retrying. Render Free can sleep after inactivity, and its restarts reset in-process throttling counters. [Render Free limits](https://render.com/docs/free).

## Revalidation and booking price checks

Release the compatible Express backend on Render before publishing the Pages frontend and its Function together. The browser sends the reviewed unit price with each booking. Pages must forward `X-Counterfoil-Price` and Express must enforce it before the new browser flow is live. This release has no schema migration or new environment variables. For rollback, roll back the Pages build and Function before rolling back Express.

A visible signed-in tab makes about six steady-state GETs per minute for each active resource. Filtered Events and My Bookings each use two resources. Focus, reconnection and mutations can trigger extra reads. Hidden and offline tabs pause automatic reads. Failures back off up to one minute and respect a longer server retry delay. Render and Neon may see more activity during use, including fewer idle periods. Check traffic and quota usage after release.

The opt-in [two-session Chromium regression](../backend/tests/browser/revalidation.mjs) runs against the compiled application and disposable PostgreSQL. Build both packages first, then run from `backend` with `.env.test` pointing at the dedicated test database. Set `PLAYWRIGHT_MODULE` to the absolute path of an installed Playwright module. Optionally set `PLAYWRIGHT_EXECUTABLE` to an installed Chromium binary.

```sh
node --env-file=.env.test tests/browser/revalidation.mjs
```

## Rollback and secret rotation

Record the known-good Pages production deployment, Render deployment and schema compatibility before releasing. If the problem is frontend-only, select the prior successful production deployment in Pages and choose **Rollback to this deployment**. If the backend must also roll back, verify schema compatibility, then use Render **Deploys → Rollback** for the matching known-good build. Free Render retains a limited rollback window. Recheck both services' environment values and repeat the deployed smoke checks. [Pages rollback](https://developers.cloudflare.com/pages/configuration/rollbacks/) · [Render rollback](https://render.com/docs/rollbacks).

Do not expose an older Render build that lacks the proxy gate while using the split architecture. Roll forward or suspend the affected service if no compatible protected build exists. Code rollback leaves the Neon schema and data in place. If a migration is incompatible, stop writes and plan a forward repair or a coordinated restore that accounts for post-release writes.

Rotate the proxy secret on both services in a maintenance window and redeploy both. Requests fail closed while secrets differ. Keep the JWT signing secret stable unless deliberate session invalidation is required.

## Same-origin Express fallback

From the repository root, build both packages with `npm ci --include=dev` and `npm run build` in each directory. Keep `frontend/dist` in the deploy artifact beside `backend`. Start `node dist/server.js` from `backend` with `NODE_ENV=production`, `APP_ORIGIN` set to the fallback site's exact HTTPS origin, and the production database and JWT settings. Omit `COUNTERFOIL_PROXY_SECRET` entirely so Express serves the frontend. Use `TRUST_PROXY_HOPS=0` for direct traffic or set a verified hop count following [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies.html). Switching hosts requires signing in again because the cookie is host-only. The Free Render Blueprint above builds only the backend. For the fallback build, use the repository root instead.

## Local verification of the split deployment

All 390 tests passed, including the 378 existing cases. Vitest ran 93 backend unit and HTTP tests, 201 PostgreSQL integration tests and 96 frontend tests. Both packages passed type checking, lint, formatting and production builds. The proxy integration test sent requests through the Function handler to a real Express listener backed by disposable local PostgreSQL. Wrangler compiled the Function and locally served a filtered SPA deep link, a static bundle and a fail-closed API response with dummy bindings. The hosted Cloudflare-to-Render path, production cookies and Neon connection still require the deployed smoke checks above.

## Historical Stage 5A checks

A fresh source copy with both locked installs passed **378 tests** (93 backend unit and HTTP, 199 PostgreSQL integration, 86 frontend), both type checks, lint, formatting checks and production builds. These include 17 additional cases. The [Stage 4 report](test-report.md) retains historical coverage. Coverage was not measured again. These measurements predate the Cloudflare proxy change and do not include hosted latency.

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

## Read-only smoke results · 13 December 2026

Four ordinary HTTPS GETs succeeded with certificate verification enabled. No authenticated session, production mutation, load test or deployment was attempted.

| Host | Path | Observed |
| --- | --- | --- |
| counterfoil-9cx.pages.dev | / | 200 |
| counterfoil-9cx.pages.dev | /api/health | 200, status ok, no-store |
| counterfoil-9cx.pages.dev | /api/auth/session | 401 anonymous, Unauthorized, no-store |
| counterfoil-api-x4bs.onrender.com | /api/health | 200, status ok |

All three API responses included nosniff, DENY framing and same-origin referrer policy. Public health bypasses database work. These results cannot identify the deployed commit or establish database readiness. Record deployed revisions and migration evidence separately. The authenticated and direct-origin checks above remain outstanding. Local [verification](test-report.md) includes a dropdown correction absent from this deployment activity.

## Reviewer access

Prefer the existing local development seed in an isolated database for administrator CRUD. Provide setup instructions privately and use synthetic future events with no bookings for update, reschedule and deletion. Use a separate booked event to demonstrate restrictions. For a hosted demonstration, the owner can drive a screen share without distributing an administrator password. A dedicated hosted reviewer account would require owner approval and a retirement plan. Removing a role does not revoke already issued JWTs immediately.

The owner reported one external synthetic account with one cancelled booking. Leave both records intact. No hosted records were queried to confirm this observation. Keep the one-hour expiry and sign in again when needed.
