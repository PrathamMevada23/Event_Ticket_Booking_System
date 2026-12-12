# Stage 3B · Browser authentication proposal

**RED review only.** [The current contract](api.md) still applies. Retain the 11 assessment endpoints and the existing one-hour HS256 JWT with its signature, issuer, audience and expiry checks. Add two browser endpoints and an opt-in login response. No new dependency, database table, refresh token or sliding expiry.

## Proposed browser contract

| Request | Result |
| --- | --- |
| POST /api/auth/register | Existing 201 customer identity. Never accept a client role. |
| POST /api/auth/login with `X-Counterfoil: browser` | Check credentials as today. Return 204 with Set-Cookie and no JSON token. Failed authentication issues no cookie. |
| GET /api/auth/session | Verify the cookie. Return 200 with only `{ user: { id, role }, expiresAt }` where expiresAt is the original JWT expiration in UTC ISO format. Return 401 for missing, invalid or expired credentials. Never renew the token. |
| POST /api/auth/logout | Empty body. Return 204 and expire the same cookie with matching name, host scope, path and flags, even for an invalid or missing session. |

Use `Cache-Control: no-store` for authentication responses and private data. Unmarked login keeps the 200 JSON token response without issuing a cookie. Preserve all explicit Authorization header checks, including rejecting an invalid header when a valid cookie is present. Existing bearer clients need no browser headers. Never accept a token in the URL.

## Browser and server boundaries

- Use relative, same-origin requests. Keep the verified identity and expiry only in React memory. Never persist credentials or JWTs in Web Storage. No permissive CORS.
- Require an exact configured Origin and `X-Counterfoil: browser` for browser registration, login and logout. Reject foreign browser origins on auth writes. Unmarked non-browser login and registration stay compatible and cannot set a browser cookie.
- Require `X-Counterfoil: <expected user UUID>` on cookie-authenticated event and booking requests. Match it to the verified subject. This value is public, never a credential or role. A mismatch means the tab's identity is stale. Reject it with 401 before accessing data. Check roles and ownership on the server as today.
- For every cookie-authenticated POST, PUT or DELETE, require the custom header and exact Origin before any change. Reject missing, opaque, wrong-port or foreign origins and missing markers with 403. Never construct trust from Host or forwarded headers. The custom header requires cross-origin preflight. Keep such requests disallowed. SameSite is an additional safeguard. See [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- Use a host-only cookie with `HttpOnly; SameSite=Strict; Path=/; Max-Age=3600`. On HTTPS use `__Host-counterfoil` with Secure. Only local loopback HTTP uses `counterfoil` without Secure. Omit Domain. The server enforces exp even if the cookie remains. See [MDN cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).
- Clearing a cookie removes the browser's copy. A copied JWT remains usable until expiry. Immediate individual revocation would require additional server state. HttpOnly limits direct token access but cannot prevent scripts on the trusted origin from making requests.

## Navigation and failure handling

1. Begin with an accessible session check before rendering sign-in or fetching private content. Restore permitted routes, including validated Events filters, for the same signed-in account. Use Events for customers and Box Office for administrators by default. Never follow an arbitrary redirect parameter.
2. With no valid session, replace a protected URL and its query and fragment with `/login`. Keep intentional registration accessible. On transient restore failure show a retry action. Discard private state on expiry or a protected 401.
3. After confirmed registration, submit the same credentials once to browser login and verify the cookie through GET session. Confirm the registered customer identity before opening Events. If signing in or confirming the cookie fails, clear the password and explain that the account exists. Offer sign-in without repeating registration.
4. On logout or account change, unmount private content, abort outstanding work and ignore late results. Hide private data immediately. If logout fails, warn that the browser session may remain active and offer a retry. Revalidate on tab return to catch account changes. Never replay a booking or admin mutation.

## Deployment

During development use `http://127.0.0.1:5173` as the default APP_ORIGIN. Vite proxies relative /api calls to the API on port 3000. Keep the hostname consistent. Cookies are not port-isolated. Use a dedicated trusted host.

For the planned [Render web service](https://render.com/docs/web-services) configure NODE_ENV=production, a stable JWT_SECRET and APP_ORIGIN as the exact public HTTPS origin. Fail closed if the origin is absent or unsafe. The current server binds loopback only. Deployment separately needs the assigned PORT on 0.0.0.0, Express serving the built frontend and SPA fallback for direct navigation after API routing. Preserve Origin and Set-Cookie through TLS termination. Neon needs no session schema. No deployment is part of this checkpoint.

## Test migration

The previous Stage 1 temporary browser check waited for the email input after reload. The committed frontend suite had no equivalent refresh assertion. Its separate registration test required returning to sign-in. Stage 3B replaces that expectation and adds permanent remount, filtered-route and fallback coverage. During GREEN, adapt the existing synchronous sign-in helpers and bearer-only browser fixtures to await restoration and assert cookie-mode requests. Preserve their functional assertions and the backend bearer tests.
