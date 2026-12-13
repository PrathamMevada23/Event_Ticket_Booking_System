// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';
import { onRequest } from '../functions/api/[[path]]';

const env = {
  RENDER_ORIGIN: 'https://counterfoil.onrender.com',
  COUNTERFOIL_PROXY_SECRET: 'a'.repeat(64),
};
afterEach(() => vi.unstubAllGlobals());

test('forwards API requests once and preserves credentials, CSRF and throttling without caching', async () => {
  const fetch = vi.fn(async (url: URL, init: RequestInit) => {
    expect(String(url)).toBe(
      env.RENDER_ORIGIN + '/api/bookings?tag=a&tag=b%2B',
    );
    const forwarded = new Request(url, init);
    expect(forwarded.method).toBe('POST');
    expect(await forwarded.text()).toBe('{"quantity":2}');
    for (const [name, value] of Object.entries({
      cookie: '__Host-counterfoil=example',
      authorization: 'Bearer example',
      origin: 'https://counterfoil.pages.dev',
      'content-type': 'application/json',
      'x-counterfoil': 'browser',
      'x-counterfoil-price': '1500',
      'x-counterfoil-proxy-secret': env.COUNTERFOIL_PROXY_SECRET,
      'x-counterfoil-client-ip': '192.0.2.10',
    }))
      expect(forwarded.headers.get(name)).toBe(value);
    expect(forwarded.headers.has('X-Forwarded-For')).toBe(false);
    expect(forwarded.headers.has('Forwarded')).toBe(false);
    expect(init.redirect).toBe('manual');
    expect(init.cache).toBe('no-store');
    return new Response('limited', {
      status: 429,
      headers: {
        'Retry-After': '15',
        'Cache-Control': 'public, max-age=900',
      },
    });
  });
  vi.stubGlobal('fetch', fetch);
  const response = await onRequest({
    env,
    request: new Request(
      'https://counterfoil.pages.dev/api/bookings?tag=a&tag=b%2B',
      {
        method: 'POST',
        body: '{"quantity":2}',
        headers: {
          Cookie: '__Host-counterfoil=example',
          Authorization: 'Bearer example',
          Origin: 'https://counterfoil.pages.dev',
          'X-Counterfoil': 'browser',
          'X-Counterfoil-Price': '1500',
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.0.2.10',
          Forwarded: 'for=203.0.113.1',
          'X-Forwarded-For': '203.0.113.1',
          'X-Counterfoil-Client-IP': '203.0.113.1',
          'X-Counterfoil-Proxy-Secret': 'forged',
        },
      },
    ),
  });
  expect(response.status).toBe(429);
  expect(response.headers.get('Retry-After')).toBe('15');
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.text()).toBe('limited');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('preserves separate Set-Cookie headers on a bodyless response', async () => {
  const cookies = [
    '__Host-counterfoil=example; Secure; HttpOnly; SameSite=Strict; Path=/',
    'other=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/',
  ];
  const headers = new Headers();
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(null, { status: 204, headers })),
  );
  const response = await onRequest({
    env,
    request: new Request('https://counterfoil.pages.dev/api/auth/login'),
  });
  expect(response.status).toBe(204);
  expect(response.headers.getSetCookie()).toEqual(cookies);
});

test.each([
  'http://counterfoil.onrender.com',
  'https://example.test',
  'https://counterfoil.onrender.com@elsewhere.test',
  'https://counterfoil.onrender.com/extra',
])(
  'rejects a misconfigured upstream %s without making a request',
  async (origin) => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const response = await onRequest({
      env: { ...env, RENDER_ORIGIN: origin },
      request: new Request('https://counterfoil.pages.dev/api/health'),
    });
    expect(response.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  },
);

test('rejects non-API paths, including normalized traversal', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const response = await onRequest({
    env,
    request: new Request('https://counterfoil.pages.dev/api/%2e%2e/events'),
  });
  expect(response.status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

test.each(['redirect', 'failure'])(
  'does not replay a mutation after upstream %s',
  async (mode) => {
    const fetch = vi.fn();
    if (mode === 'redirect')
      fetch.mockResolvedValue(Response.redirect('https://example.test/', 307));
    else fetch.mockRejectedValue(new Error('private upstream failure'));
    vi.stubGlobal('fetch', fetch);
    const response = await onRequest({
      env,
      request: new Request('https://counterfoil.pages.dev/api/bookings', {
        method: 'DELETE',
      }),
    });
    expect(response.status).toBe(502);
    expect(response.headers.has('Location')).toBe(false);
    expect(await response.text()).not.toContain('private upstream');
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);

test('preserves a bodyless non-redirect 304', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(null, { status: 304 })),
  );
  const response = await onRequest({
    env,
    request: new Request('https://counterfoil.pages.dev/api/events', {
      method: 'HEAD',
    }),
  });
  expect(response.status).toBe(304);
  expect(response.body).toBeNull();
});
