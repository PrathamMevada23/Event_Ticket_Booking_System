# Backend API contract

Use relative `/api` URLs from the frontend. Vite forwards them to Express in development. In the split production deployment, use the Cloudflare Pages origin for bearer clients as well as browser requests. Send JSON bodies with `Content-Type: application/json`. All event and booking routes require authentication. Responses containing private data use `Cache-Control: no-store`. The original 11 assessment endpoints support bearer clients. Browsers opt into cookie login and use two additional session endpoints.

## Authentication request limits

Browser and API clients share separate network budgets of 60 login attempts and 30 registration attempts per minute. The network key uses the client IPv4 address or IPv6 /56 prefix. Ten failed logins with valid input for the same normalized email and network exhaust a second ten-minute budget. Successful logins are removed from that second count. Invalid JSON still consumes the network budget. Existing bearer tokens and session checks are unaffected.

HTTP 429 returns `{"error":"Too many attempts. Try again later."}` with `Retry-After` in seconds. Wait before manually trying again. Limits use in-memory windows per process. See [proxy configuration](production.md).

## Browser sessions

| Request | Behavior |
| --- | --- |
| `POST /api/auth/register` | Same 201 identity as below. The UI then logs in once and confirms the new customer ID. If that fails, sign in with the existing account. |
| `POST /api/auth/login` | With the browser marker, returns 204 with an HttpOnly cookie. No JWT in JSON. |
| `GET /api/auth/session` | Cookie only. Returns 200 with `{ user: { id, role }, expiresAt }` (UTC ISO string). Missing, invalid, expired or duplicate cookies and explicit Authorization return 401. No renewal. |
| `POST /api/auth/logout` | Empty body. Returns 204 and expires the cookie even if absent or invalid. A copied JWT remains valid until its original expiry. |

Browser auth POSTs use `X-Counterfoil: browser`, the exact configured Origin and no Authorization header. Invalid origins or markers return 403. Unmarked login and registration remain available for API clients and never set cookies. Browser event and booking requests instead send `X-Counterfoil: <user UUID>` from the session. The server checks this against the signed subject to reject stale tabs (401). Writes also require the exact Origin and header (403 if missing). Keep CORS closed. Administrators can search, book and manage their own bookings as well as manage events.

For protected resources an explicit Authorization header takes precedence. Invalid bearer credentials return 401 even with a valid cookie. Never combine credentials in the UI. See [session security and deployment](browser-auth-proposal.md).

## Registration and bearer login

Send `Authorization: Bearer <token>` on subsequent event and booking calls. Omit the browser marker.

| Route | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `{ "email": "customer@example.test", "password": "a sample passphrase" }` | `201` with `{ user: { id, email, role } }`           | `400` invalid input, including a client-supplied role. `409` email already registered.      |
| `POST /api/auth/login`    | Same email and password fields                                            | `200` with `{ token }` and `Cache-Control: no-store` | `400` malformed JSON. `401` invalid credentials, including unknown email or wrong password. |

Email is trimmed and lowercased. Passwords contain 8–128 UTF-16 code units and retain whitespace. Registration uses the database's `customer` role default and returns the public identity. Login is the token-issuing endpoint. Token claims include `sub` (user UUID), `role` (`customer` or `admin`), `iat`, `exp`, issuer `event-booking-api`, and audience `event-booking-client`. Authentication verifies the signature and claims. Treat the token as a credential.

## Events

The event object includes `id` (UUID), `eventCode`, `name`, `venue`, `category`, `startsAt` (UTC ISO 8601 timestamp), `ticketPriceMinor` (integer paise), `capacity`, and `availableSeats` (integers).

| Method and path                  | Access    | Body or query                                                                             | Success                          | Documented failures                                                                                                                                                        |
| -------------------------------- | --------- | ----------------------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/events`                | Signed in | None                                                                                      | `200` with `{ events: Event[] }` | `401`                                                                                                                                                                      |
| `GET /api/events/search`         | Signed in | Optional search filters listed below                                                      | `200` with `{ events: Event[] }` | `400` invalid filters. `401`.                                                                                                                                              |
| `POST /api/events`               | Admin     | `{ eventCode, name, venue, category, startsAt, ticketPriceMinor, capacity }`              | `201` with `{ event: Event }`    | `400` invalid input. `401` or `403`. `409` duplicate code.                                                                                                                 |
| `PUT /api/events/:id`            | Admin     | Any nonempty subset of `{ eventCode, name, venue, category, startsAt, ticketPriceMinor }` | `200` with `{ event: Event }`    | `400` invalid ID, invalid fields, or inventory fields. `401` or `403`. `404` event missing. `409` duplicate code or a changed start time on an event with booking history. |
| `DELETE /api/events/:id`         | Admin     | None                                                                                      | `204` with an empty body         | `400` invalid ID. `401` or `403`. `404` event missing. `409` the event has confirmed or cancelled booking history.                                                         |
| `POST /api/events/:id/add-seats` | Admin     | `{ "seats": 5 }`                                                                          | `200` with `{ event: Event }`    | `400` invalid ID, invalid quantity, or capacity overflow. `401` or `403`. `404` event missing.                                                                             |

Creation requires every listed field and initializes available seats to capacity. Event codes are trimmed and uppercased. Codes, names, venues, and categories must be nonblank. Capacity and price accept integers from zero to 2,147,483,647. Seat additions require a positive integer and increment capacity and available seats together. Submit timezone-aware ISO 8601 timestamps, for example `2030-07-20T18:30:00+05:30`. The admin form requires a future time in IST. The API validates timestamp syntax and accepts historical events, which are excluded from upcoming results and cannot be booked. Start times can be edited while booking history is empty.

Both reads return upcoming events, including sold-out events, ordered by `startsAt` and then by `id` ascending. They return an empty array when there are no matches.

| Search query parameter           | Matching rule                                                 |
| -------------------------------- | ------------------------------------------------------------- |
| `name`, `venue`                  | Nonblank text, matched as case-insensitive literal substrings |
| `category`                       | Nonblank text, matched case-insensitively as an exact value   |
| `startDate`, `endDate`           | Inclusive timezone-aware ISO 8601 bounds                      |
| `minPriceMinor`, `maxPriceMinor` | Inclusive nonnegative integer paise bounds                    |

Filters combine with AND. Reversed ranges, repeated keys, and unknown filter names produce `400`. URL-encode time zone offsets when building the query string.

## Bookings

The booking object includes `id` and `eventId` (UUIDs), `tickets` (positive integer), `totalPriceMinor` (decimal string in paise), `status` (`confirmed` or `cancelled`), `bookedAt` (UTC ISO 8601), and `cancelledAt` (UTC ISO 8601 or `null`). The total reflects the price at booking time and survives price edits and cancellation. Keep totals as strings or convert to `BigInt` when exact arithmetic is needed.

| Method and path                 | Body               | Success                              | Documented failures                                                                                                        |
| ------------------------------- | ------------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/events/:id/book`     | `{ "tickets": 2 }` | `201` with `{ booking: Booking }`    | `400` invalid ID or quantity. `401`. `404` event missing. `409` event started or seats insufficient.                       |
| `GET /api/bookings/me`          | None               | `200` with `{ bookings: Booking[] }` | `401`.                                                                                                                     |
| `POST /api/bookings/:id/cancel` | None               | `200` with `{ booking: Booking }`    | `400` invalid ID. `401`. `404` booking missing or owned by another user. `409` event started or booking already cancelled. |

Booking clients can send `X-Counterfoil-Price` with the reviewed unit price as an integer in paise. Express checks it under the event lock before writing. A malformed header returns `400`. A changed price returns `409` without reserving seats. Clients that omit the optional header retain the existing booking behavior. The Pages Function forwards the header for the browser.

My Bookings returns both statuses, sorted by `bookedAt` descending and `id` ascending for ties. It returns only the caller's records. Use `eventId` to match upcoming events in the event list. Booking responses carry the event ID, and started events no longer appear in the event list. On cancellation, refresh inventory as well as the caller's booking record. For an uncertain mutation outcome, treat the booking history and event inventory from the API as authoritative.

## Errors and health

Matched routes return JSON with an `error` string for the failures above. Protected routes send `401` for missing or invalid tokens and `403` for an authenticated user who lacks an admin role. Unexpected handler failures return a generic `500`. Use the HTTP status to drive client behavior and the error text for display.

`GET /api/health` is public and returns `200` with `{ "status": "ok" }` for process liveness.

## Client behaviour verified on 13 December

Login issues a one-hour token. Session inspection and background refresh do not extend it. On expiry, discard private state and sign in again. Logout clears the browser cookie. An independently retained bearer token expires on its original schedule.

Category text keeps its stored spelling. The programme filter combines case variants such as Concert and concert, keeping the current selection or first displayed spelling. A price conflict requires another confirmation. If a write response is lost, refresh inventory and personal history before deciding whether to retry. A matching booking alone cannot identify which request succeeded.
