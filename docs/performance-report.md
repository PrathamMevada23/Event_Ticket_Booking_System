# Counterfoil local performance verification

13 December 2026 · base `9bd9936` · Node 22.23.2 · local Docker PostgreSQL 16 test service

One burst at each concurrency level completed **1,116 requests with zero failures**. Each of 186 successful bookings had one cancellation and each event finished with its original available seats. The test schema was dropped. These short samples describe this machine and data set only.

| Users | Requests | Req/s | p50 ms | p95 ms | p99 ms | Failed | Peak clients / queued | RSS MiB | CPU ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6 | 125 | 6.5 | 17.5 | 17.5 | 0 | 1 / 0 | 99 | 67 |
| 10 | 60 | 937 | 5.9 | 21.3 | 21.8 | 0 | 10 / 0 | 106 | 61 |
| 25 | 150 | 1346 | 13.4 | 38.6 | 47.2 | 0 | 10 / 15 | 115 | 129 |
| 50 | 300 | 1523 | 25.3 | 57.0 | 73.0 | 0 | 10 / 40 | 129 | 225 |
| 100 | 600 | 1698 | 43.1 | 105.2 | 120.4 | 0 | 10 / 90 | 140 | 331 |

## Reproduction and interpretation

With the project's dedicated test service healthy on loopback port 5433 and backend dependencies installed, run from `backend` with the local test configuration only.

```sh
npm run build
node --env-file=.env.test ../docs/local-workload.mjs
```

The [harness](local-workload.mjs) uses the application test URL guard, random migrated schema, ephemeral loopback HTTP listener and locally signed tokens for 100 synthetic customers. It reuses the first N accounts and adds one future event with N seats per stage. Each user lists events, filters by category, books one seat, checks personal history, cancels and refreshes inventory. After each stage SQL checks capacity, availability, booking count and cancelled count all equal N. Separate integration races cover excess demand and duplicate cancellation.

Request times include JSON consumption. Percentiles use nearest rank across all six operations. Throughput divides completed requests by burst time, excluding setup and reconciliation. CPU is combined user and system time for the Node server and driver. RSS and application pool clients and waiters were sampled every 2 ms. The migration connection, PostgreSQL CPU and Docker memory are outside these figures.

Queueing appeared above ten clients. At 100 users the sampled queue reached 90 and p95 exceeded 100 ms. Sustained traffic, larger histories, login hashing, WAN latency, provider quotas and database wake-up could change these numbers substantially. The six-request sample has little tail precision. No production load was generated.

## Resilience

An extra authenticated GET delayed by 3 seconds before Express returned 200 in 3,028 ms. This models startup delay only. The burst uses immediate refresh reads. Actual polling timers, hidden-tab pauses, delayed reads, failure backoff and stale response handling ran separately in `frontend/tests/revalidation.test.tsx`. Session expiry, lost booking and cancellation responses and commit failure ran in the regression suites. No real provider outage or sustained soak was simulated.

## Repeatability check

An intermediate script rename caused a setup error before any requests. The empty, newly created test schema was verified and removed. The corrected saved script then completed all five stages with zero failures, reconciled another 186 bookings and cancellations and reported schema cleanup. The delayed read returned 200 in 3,029 ms. The first table and repeat below are separate observations.

| Users | Requests | Req/s | p50 ms | p95 ms | p99 ms | Failed | Peak clients / queued | RSS MiB | CPU ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6 | 135 | 5.1 | 18.0 | 18.0 | 0 | 1 / 0 | 100 | 62 |
| 10 | 60 | 947 | 5.8 | 22.3 | 26.6 | 0 | 10 / 0 | 106 | 59 |
| 25 | 150 | 1369 | 12.6 | 39.7 | 47.4 | 0 | 10 / 14 | 116 | 125 |
| 50 | 300 | 1429 | 25.0 | 60.4 | 76.6 | 0 | 10 / 40 | 130 | 234 |
| 100 | 600 | 1618 | 45.9 | 111.2 | 118.3 | 0 | 10 / 90 | 139 | 339 |
