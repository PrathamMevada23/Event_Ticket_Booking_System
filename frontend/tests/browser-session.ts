import { afterEach, vi } from 'vitest';

export function identity(role: 'customer' | 'admin' = 'customer') {
  return {
    user: { id: crypto.randomUUID(), role },
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  };
}
export const anonymous = () =>
  Response.json({ error: 'Unauthorized' }, { status: 401 });
export const sessionPath = '/api/auth/session';
export const registration = '/api/auth/register';
export const login = '/api/auth/login';
export const logout = '/api/auth/logout';

export function browserApi(
  handler: (path: string, request: Request) => Response | Promise<Response>,
) {
  const calls: Request[] = [];
  vi.stubGlobal(
    'fetch',
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(
        typeof input === 'string' ? new URL(input, location.href) : input,
        init,
      );
      const url = new URL(request.url);
      if (url.origin !== location.origin)
        throw new Error('Unexpected API origin');
      calls.push(request.clone());
      return handler(url.pathname, request);
    },
  );
  return calls;
}
afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

export function cookieClient(role: 'customer' | 'admin' = 'customer') {
  const session = identity(role);
  let active = false;
  return {
    auth(request: Request) {
      const path = new URL(request.url).pathname;
      if (path === sessionPath)
        return active ? Response.json(session) : anonymous();
      if (path !== login && path !== logout) return;
      if (
        request.method !== 'POST' ||
        request.headers.get('X-Counterfoil') !== 'browser' ||
        request.headers.has('Authorization')
      )
        return anonymous();
      active = path === login;
      return new Response(null, { status: 204 });
    },
    authorized(request: Request) {
      return (
        active &&
        request.headers.get('X-Counterfoil') === session.user.id &&
        !request.headers.has('Authorization') &&
        request.credentials !== 'omit'
      );
    },
  };
}
