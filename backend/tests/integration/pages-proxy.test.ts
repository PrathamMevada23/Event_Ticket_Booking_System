import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { afterAll, expect, test, vi } from 'vitest';
import { onRequest } from '../../../frontend/functions/api/[[path]].js';
import { createApp } from '../../src/app.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getIntegrationDatabaseConfig());
afterAll(() => pool.end());

test('browser cookies and bearer auth work end-to-end through the proxy, including CSRF rejection and logout', async () => {
  const appOrigin = 'https://counterfoil.pages.dev';
  const edgeProxySecret = 'a'.repeat(64);
  const env = {
    RENDER_ORIGIN: 'https://counterfoil.onrender.com',
    COUNTERFOIL_PROXY_SECRET: edgeProxySecret,
  };
  const app = createApp({
    pool,
    jwtSecret: randomUUID(),
    appOrigin,
    edgeProxySecret,
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Expected a TCP listener');
    const nativeFetch = fetch;
    vi.stubGlobal('fetch', (url: URL, options: RequestInit) => {
      expect(url.origin).toBe(env.RENDER_ORIGIN);
      return nativeFetch(
        'http://127.0.0.1:' + address.port + url.pathname + url.search,
        options,
      );
    });
    const send = (
      path: string,
      headers: Record<string, string> = {},
      method = 'GET',
      body?: string,
    ) =>
      onRequest({
        env,
        request: new Request(appOrigin + '/api' + path, {
          method,
          body,
          headers: { 'CF-Connecting-IP': '192.0.2.1', ...headers },
        }),
      });

    const credentials = JSON.stringify({
      email: randomUUID() + '@example.test',
      password: randomUUID(),
    });
    const browserHeaders = {
      Origin: appOrigin,
      'X-Counterfoil': 'browser',
      'Content-Type': 'application/json',
    };
    expect(
      (await send('/auth/register', browserHeaders, 'POST', credentials))
        .status,
    ).toBe(201);
    expect(
      (
        await send(
          '/auth/login',
          { ...browserHeaders, Origin: 'https://foreign.example' },
          'POST',
          credentials,
        )
      ).status,
    ).toBe(403);
    const login = await send(
      '/auth/login',
      browserHeaders,
      'POST',
      credentials,
    );
    expect(login.status).toBe(204);
    const setCookie = login.headers.get('Set-Cookie');
    expect(setCookie).toMatch(
      /^__Host-counterfoil=.*; Path=\/;.*HttpOnly; Secure; SameSite=Strict$/,
    );
    const Cookie = setCookie!.split(';')[0];
    expect((await send('/auth/session', { Cookie })).status).toBe(200);
    expect((await send('/auth/logout', { Cookie }, 'POST')).status).toBe(403);
    const logout = await send(
      '/auth/logout',
      { ...browserHeaders, Cookie },
      'POST',
    );
    expect(logout.status).toBe(204);
    expect(logout.headers.get('Set-Cookie')).toMatch(/^__Host-counterfoil=;/);
    const bearer = await send(
      '/auth/login',
      { 'Content-Type': 'application/json' },
      'POST',
      credentials,
    );
    expect(bearer.status).toBe(200);
    expect(bearer.headers.get('Set-Cookie')).toBeNull();
    const { token } = await bearer.json();
    expect(
      (
        await send('/events?category=concert', {
          Authorization: 'Bearer ' + token,
        })
      ).status,
    ).toBe(200);
  } finally {
    vi.unstubAllGlobals();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
