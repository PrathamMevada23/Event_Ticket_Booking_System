# Event Ticket Booking System

Software Craftsperson Internship assessment for Incubyte. The Express and PostgreSQL backend implements all 11 assessment routes for authentication, events, and bookings. The Counterfoil frontend provides customer booking and administrator inventory workflows. Two additional endpoints restore and clear browser sessions. See the [API contract](docs/api.md) for integration details and the [full-stack test report](docs/test-report.md) for verification results.

## Counterfoil in use

These captures use disposable PostgreSQL records. Customers can filter the programme, reserve tickets and cancel eligible bookings. Administrators can also manage events and increase capacity.

![Programme with date stubs, available seats and a sold-out event](docs/screenshots/final/programme1440.png)

![My Bookings with a selected issued ticket](docs/screenshots/final/archive1440.png)

![Administrator inventory ledger showing exact capacity, reserved and available seats](docs/screenshots/final/ledger1440.png)

[Mobile ticket confirmation](docs/screenshots/final/issued390.png) · [Tablet seat extension preview](docs/screenshots/final/extension768.png)

## Stack and prerequisites

- Node.js 22 LTS (22.13 or newer within the 22.x line), npm, and Git.
- Express and strict TypeScript for the API. React, Vite, and Tailwind CSS for the frontend.
- PostgreSQL 16 via Docker Compose or a local installation, with a node-postgres pool and versioned SQL migrations.
- Vitest, Supertest, and React Testing Library for tests. ESLint, Prettier, and EditorConfig for code quality.

## Local database

From the repository root, start both local PostgreSQL services:

```sh
docker compose up -d --wait
docker compose ps
```

The development database is `event_booking` on `127.0.0.1:5432`. The test database is `event_booking_test` on `127.0.0.1:5433`. Stopping the test container clears its database. The development volume persists across `docker compose down`.

Compose reads overrides from an optional root `.env`. Copy `.env.example` if you need to change a port or local credential. Keep connection URLs in sync with those overrides. PostgreSQL applies initial role and password settings when initializing a fresh data directory.

If Docker is unavailable, install PostgreSQL 16 locally. In a local administrator's `psql` session, create two databases with dedicated login roles and set local passwords:

```sql
CREATE ROLE event_booking_dev LOGIN;
CREATE ROLE event_booking_test LOGIN;
\password event_booking_dev
\password event_booking_test
CREATE DATABASE event_booking OWNER event_booking_dev;
CREATE DATABASE event_booking_test OWNER event_booking_test;
```

Set both URLs to your local PostgreSQL port, typically `5432`. Use the test role only in the test database.

### Run migrations

After installing backend dependencies with `npm ci`, use `npm run migrate` from `backend/` with `DATABASE_URL` in `.env`. It applies pending migrations to the development database's `public` schema. Use a role that can create the migration history table and apply the schema DDL. Running the command again reports when there are no pending migrations.

Migration files use names such as `005_add_example.sql`. Add a new version for each schema change and keep applied files byte-for-byte intact. `schema_migrations` records the version, filename, checksum, and application time. A transaction-scoped advisory lock serializes runners for the same schema. All pending changes and their history records commit together. Keep SQL files schema-local and compatible with execution inside a PostgreSQL transaction. The runner owns transaction control.

If a schema already has application tables and no recorded history, the runner reports that it needs reconciliation. For a manually migrated development database, review its schema and migration history before adopting the runner. For local migration verification, `npm run migrate:test` applies the same files to a separate `event_booking_test_migrations` schema using `TEST_DATABASE_URL`.

## Run the backend

Start the development database and set `DATABASE_URL` in `backend/.env` using `backend/.env.example` as a guide. Generate a local JWT signing secret in the shell that starts the API, or supply a persistent value in the ignored `backend/.env` file.

```sh
cd backend
export JWT_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))')"
npm ci
npm run migrate
npm run dev
```

The local API listens at `http://127.0.0.1:3000`. Check it with `curl http://127.0.0.1:3000/api/health`. This endpoint checks HTTP liveness. To run compiled JavaScript, use `npm run build` and `npm start`.

### Seed local development data

After migrating the local database, set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in the ignored `backend/.env` file or supply them through the shell environment. Choose an email reserved for development and a password that meets the regular registration requirements.

```sh
cd backend
npm run seed:dev
```

The command requires a loopback `DATABASE_URL` (`127.0.0.1` or `[::1]`) without URL options. It creates the admin and three future sample events in a transaction. A rerun keeps existing admins, their passwords, and events with the same codes. An email already registered as a customer causes the entire seed to fail. Start dates are relative to the database clock when each sample is first inserted. The script reports counts and administrator creation status.

## Run the frontend

In another terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open [the development frontend](http://127.0.0.1:5173). The dev server forwards relative `/api` requests to Express. Use `npm run build` to compile the app. For a local preview on a different port, restart the API with APP_ORIGIN matching the exact preview origin. Keep the same loopback hostname throughout.

## Browser deployment

Serve `frontend/dist` and proxy `/api` to Express at one HTTPS origin. Route direct GETs for `/login`, `/register`, `/events`, `/bookings` and `/admin` to `index.html`. Keep API errors outside the SPA fallback. Preserve Origin, Cookie, Set-Cookie and X-Counterfoil headers. Disable shared caching for private responses. Keep CORS closed.

Set `NODE_ENV=production`, `APP_ORIGIN=https://your-public-host.example` (no path or trailing slash), a stable secret and the database URL on the server. Missing or unsafe production origins prevent startup. The current API listens on loopback and needs a co-located proxy or a separate hosting adapter for public ingress. Vite's dev proxy is not included in the build. See [browser authentication](docs/browser-auth-proposal.md) for cookie scope, expiry and the planned hosting configuration.

## Environment

| Variable                                              | Where                                 | Purpose                                                       |
| ----------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Root `.env`                           | Local development database settings                           |
| `POSTGRES_TEST_PASSWORD`, `POSTGRES_TEST_PORT`        | Root `.env`                           | Isolated PostgreSQL test service settings                     |
| `PORT`                                                | `backend/.env`                        | Local HTTP port, default `3000`                               |
| `DATABASE_URL`                                        | `backend/.env`                        | Development PostgreSQL connection for the API and migrations  |
| `APP_ORIGIN` | Backend environment or `backend/.env` | Defaults to `http://127.0.0.1:5173` locally. Required HTTPS origin in production. |
| `JWT_SECRET`                                          | Backend environment or `backend/.env` | Required JWT signing secret with at least 32 bytes            |
| `TEST_DATABASE_URL`                                   | `backend/.env.test`                   | Explicit connection for PostgreSQL integration tests          |
| `API_PROXY_TARGET`                                    | `frontend/.env`                       | Vite proxy target. Match the backend port if you override it. |

The checked-in environment examples contain local-only values. Keep real environment files out of Git. Percent-encode password characters with special meaning in connection URLs.

## Test and check

Run `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`, and `npm run format:check` from each package. Backend `npm test` includes unit tests and HTTP tests without PostgreSQL. Run `npm run test:unit` for unit tests only. The three coverage commands produce independent terminal, HTML, and JSON summaries under `backend/coverage/`.

```sh
npm run test:coverage:unit
npm run test:coverage:http
npm run test:coverage:integration
```

For the PostgreSQL integration tests, start the test database, copy `backend/.env.test.example` to `backend/.env.test`, then run `npm run test:integration` from `backend`. The guard accepts only the dedicated test role and database on numeric loopback, with an explicit port and password. It reads only `TEST_DATABASE_URL`. Keep this pointed at a local service and avoid forwarding a hosted database to the test port.

Vitest migrates a fresh schema for each run and drops it during teardown. The original test database's `public` schema can retain manually applied migrations. GitHub Actions supplies a clean PostgreSQL 16 service and runs the same integration command. Auth tests inject randomly generated keys in both local and CI runs.

## My AI Usage

- **Codex** assisted with toolkit evaluation, scaffolding, schema tests, and the database infrastructure. It wrote and ran the RED tests for migration safety before implementing the fixes. It also assisted with Express routes, transaction and concurrency tests, the React interface, cookie sessions, browser journeys and the final audit.
- **ChatGPT**, **Claude** and **OpenCode** were used for brainstorming and comparing design options. The records under `prompts/` include PostgreSQL schema and authentication discussions with ChatGPT and UI design discussions with Claude.
- **Context7 MCP** was invoked directly in Codex for version and configuration docs. The earlier toolkit session also checked Context7 through a temporary MCP client.
- **Superpowers** Test-Driven Development, Systematic Debugging, and Verification Before Completion were already present as local skills. Test-Driven Development and Verification Before Completion guided scaffolding and verification. The Supabase PostgreSQL Best Practices skill guided the review of row locks and transaction boundaries.
- **Bee** was evaluated during toolkit setup. Its reviewed integration had missing references and a workflow that conflicted with the required test-first sequence, so it was skipped.
- AI sped up checking setup options and writing boilerplate. Executing the commands exposed assumptions about supported dependency versions and the local runtime. The assessment PDF and observed results guided the decisions.

Native Codex transcripts are kept in `prompts/codex/` as they become available. The transcript collection is incomplete. Before submission, reconcile all sessions with the native exports or public share links, including the final review. Only redact credentials, personal information and local paths.

The local Superpowers skill files retain their upstream attribution. To reproduce the setup, check out [obra/superpowers](https://github.com/obra/superpowers/tree/22f0b463e7a5e579904dd6211a520321035526f7) at revision `22f0b463e7a5e579904dd6211a520321035526f7` and copy the three named directories from its `skills/` into `.agents/skills/`. The local copies are Git-ignored.
