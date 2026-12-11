# Phase 0 test report

Run on December 11, 2026 with Node 22.23.2, npm 12.2.3, Docker Compose 5.1.4, and PostgreSQL 16.16.

| Check                                                                                             | Result                                                                                                                 |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm ci` in both packages                                                                         | Passed from the two lockfiles                                                                                          |
| `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm run build` in both packages | Passed                                                                                                                 |
| Backend `npm test`                                                                                | 27 passed, including 25 unit and 2 HTTP tests                                                                          |
| Backend `npm run test:unit`                                                                       | 25 passed                                                                                                              |
| Backend `npm run test:coverage`                                                                   | 27 passed. 73.33% statements and lines, 100% branches, 75% functions                                                   |
| Backend `npm run test:integration`                                                                | 1 passed. The database and role matched the dedicated test configuration                                               |
| Frontend `npm test`                                                                               | 1 passed. The application heading rendered inside the main landmark                                                    |
| `docker compose config --quiet` and `docker compose up -d --wait`                                 | Passed. Both services reached healthy status and the development database responded to a read-only query               |
| Integration run with only `DATABASE_URL` set                                                      | Failed with the expected missing `TEST_DATABASE_URL` error                                                             |
| Backend `npm start` and frontend `npm run dev` on temporary loopback ports                        | Passed. Express answered `/api/health`, Vite rendered its HTML entry, and Vite forwarded the health request to Express |

Coverage includes the server entry point. Startup was exercised by the separate process smoke check.

The first backend and frontend test runs failed to import the scaffold modules. Both suites passed after implementation. The proxy smoke check then found an assertion failure for `/api?probe=1`. Vite returned its HTML with HTTP 200 while Express returned HTTP 404. After broadening the proxy boundary to include the query delimiter, the same check passed and `/apiary` still resolved as a frontend path.

npm reported that its install script policy blocked scripts for `esbuild` and `fsevents`. The installed dependency trees passed the listed build and test checks.
