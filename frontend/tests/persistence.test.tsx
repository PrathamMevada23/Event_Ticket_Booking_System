import { concert, bookPath, reservation } from './customer/fixture';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi, afterEach } from 'vitest';
import { App } from '../src/App';
import {
  anonymous,
  browserApi,
  identity,
  login,
  registration,
  logout,
  sessionPath,
} from './browser-session';

afterEach(() => vi.restoreAllMocks());
function visit(path: string) {
  history.replaceState(null, '', path);
  return render(<App />);
}
const signIn = /sign in/i;
const signOut = /sign out/i;
const events = /upcoming events/i;
const empty = () => Response.json({ events: [] });
function submit(name: RegExp) {
  fireEvent.change(screen.getByLabelText(/email/i), {
    target: { value: 'visitor@example.test' },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: crypto.randomUUID() },
  });
  fireEvent.click(screen.getByRole('button', { name }));
}

test('pending restoration renders an accessible loading state without exposing credentials or private navigation', async () => {
  let resolve!: (response: Response) => void;
  const pending = new Promise<Response>((done) => {
    resolve = done;
  });
  const calls = browserApi(() => pending);
  visit('/events?category=concert');
  expect(screen.queryByLabelText(/email/i)).toBeNull();
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(screen.getByRole('status').textContent).toMatch(
    /session|sign.in|restoring/i,
  );
  expect(calls.map((r) => new URL(r.url).pathname)).toEqual([sessionPath]);
  resolve(anonymous());
  await screen.findByRole('button', { name: signIn });
  expect(location.pathname + location.search).toBe('/login');
});

test('refresh restores a valid customer and retains the selected filter without replaying login', async () => {
  const session = identity();
  const calls = browserApi((path) =>
    path === sessionPath ? Response.json(session) : empty(),
  );
  const view = visit('/events?category=concert');
  await screen.findByRole('heading', { name: events });
  view.unmount();
  render(<App />);
  await screen.findByRole('heading', { name: events });
  expect(
    screen.getByRole<HTMLSelectElement>('combobox', { name: /category/i })
      .value,
  ).toBe('concert');
  expect(location.pathname + location.search).toBe('/events?category=concert');
  await waitFor(() =>
    expect(
      calls.some((r) => new URL(r.url).pathname === '/api/events/search'),
    ).toBe(true),
  );
  expect(
    calls.filter((r) => new URL(r.url).pathname === sessionPath),
  ).toHaveLength(2);
  for (const r of calls) {
    expect(r.method).toBe('GET');
    expect(r.credentials).not.toBe('omit');
    expect(r.headers.has('Authorization')).toBe(false);
    if (new URL(r.url).pathname !== sessionPath)
      expect(r.headers.get('X-Counterfoil')).toBe(session.user.id);
  }
});

test.each(['admin', 'customer'] as const)(
  'an authenticated %s restoring /admin sees only permitted navigation',
  async (role) => {
    const session = identity(role);
    browserApi((path) =>
      path === sessionPath ? Response.json(session) : empty(),
    );
    visit('/admin');
    await screen.findByRole('heading', {
      name: role === 'admin' ? /inventory ledger/i : events,
    });
    expect(location.pathname).toBe(role === 'admin' ? '/admin' : '/events');
    expect(Boolean(screen.queryByRole('link', { name: /box office/i }))).toBe(
      role === 'admin',
    );
  },
);

test.each([
  ['absent', anonymous],
  [
    'expired',
    () =>
      Response.json({ ...identity(), expiresAt: '2000-01-01T00:00:00.000Z' }),
  ],
  [
    'malformed',
    () => Response.json({ ...identity(), user: { role: 'admin' } }),
  ],
] as const)(
  '%s session canonicalizes a protected URL to clean sign-in before any event fetch',
  async (_, reply) => {
    const calls = browserApi(reply);
    visit('/events?category=concert#old');
    await screen.findByRole('button', { name: signIn });
    expect(location.pathname + location.search + location.hash).toBe('/login');
    expect(calls.map((r) => new URL(r.url).pathname)).toEqual([sessionPath]);
    expect(screen.queryByRole('navigation')).toBeNull();
  },
);
test('temporary restoration failure offers retry without exposing a private view', async () => {
  let offline = true;
  const session = identity();
  browserApi((path) =>
    path !== sessionPath
      ? empty()
      : offline
        ? Promise.reject(new TypeError('offline'))
        : Response.json(session),
  );
  visit('/events');
  await screen.findByRole('alert');
  expect(screen.queryByRole('navigation')).toBeNull();
  offline = false;
  fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
  await screen.findByRole('heading', { name: events });
});

test('normal login confirms the HttpOnly session and logout clears client access across remounts', async () => {
  const session = identity();
  let signedIn = false;
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const calls = browserApi((path) => {
    if (path === sessionPath)
      return signedIn ? Response.json(session) : anonymous();
    if (path === login || path === logout) {
      signedIn = path === login;
      return new Response(null, { status: 204 });
    }
    return empty();
  });
  const view = visit('/login');
  await screen.findByRole('button', { name: signIn });
  submit(signIn);
  await screen.findByRole('heading', { name: events });
  fireEvent.click(screen.getByRole('button', { name: signOut }));
  await screen.findByRole('button', { name: signIn });
  expect(screen.queryByRole('navigation')).toBeNull();
  const posts = calls.filter((r) => r.method === 'POST');
  expect(posts.map((r) => new URL(r.url).pathname)).toEqual([login, logout]);
  for (const r of posts) {
    expect(r.headers.get('X-Counterfoil')).toBe('browser');
    expect(r.headers.has('Authorization')).toBe(false);
    expect(r.credentials).not.toBe('omit');
  }
  expect(posts[1].body).toBeNull();
  view.unmount();
  render(<App />);
  await screen.findByRole('button', { name: signIn });
  expect(writes).not.toHaveBeenCalled();
  expect(localStorage.length + sessionStorage.length).toBe(0);
});

test('logout failure hides private content and offers a retry instead of claiming the cookie was cleared', async () => {
  const session = identity('admin');
  let failed = true;
  const calls = browserApi((path) =>
    path === sessionPath
      ? Response.json(session)
      : path === logout
        ? new Response(null, { status: failed ? 503 : 204 })
        : empty(),
  );
  visit('/admin');
  await screen.findByRole('heading', { name: /inventory ledger/i });
  fireEvent.click(screen.getByRole('button', { name: signOut }));
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /sign.out|logout|log out/i,
  );
  expect(screen.queryByRole('navigation')).toBeNull();
  failed = false;
  fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
  await screen.findByRole('button', { name: signIn });
  expect(calls.filter((r) => new URL(r.url).pathname === logout)).toHaveLength(
    2,
  );
});

test.each(['login rejected', 'cookie unavailable'])(
  'registration succeeded but %s offers manual sign-in without another registration',
  async (reason) => {
    const session = identity();
    const calls = browserApi((path) => {
      if (path === registration)
        return Response.json(
          { user: { ...session.user, email: 'visitor@example.test' } },
          { status: 201 },
        );
      if (path === login && reason === 'cookie unavailable')
        return new Response(null, { status: 204 });
      return anonymous();
    });
    visit('/register');
    await screen.findByRole('button', { name: /create account/i });
    submit(/create account/i);
    await screen.findByText(/account.*created/i);
    await screen.findByRole('button', { name: signIn });
    expect(
      calls
        .filter((r) => r.method === 'POST')
        .map((r) => new URL(r.url).pathname),
    ).toEqual([registration, login]);
    expect(screen.getByLabelText<HTMLInputElement>(/^password$/i).value).toBe(
      '',
    );
    expect(location.pathname).toBe('/login');
    expect(screen.queryByRole('navigation')).toBeNull();
  },
);

test('an outstanding booking response from an administrator cannot populate a subsequent customer session', async () => {
  const admin = identity('admin');
  const customer = identity();
  let active: typeof admin | undefined = admin;
  let resolve!: (response: Response) => void;
  const pending = new Promise<Response>((done) => {
    resolve = done;
  });
  const calls = browserApi((path) => {
    if (path === sessionPath)
      return active ? Response.json(active) : anonymous();
    if (path === logout || path === login) {
      active = path === login ? customer : undefined;
      return new Response(null, { status: 204 });
    }
    if (path === '/api/bookings/me')
      return active === admin ? pending : Response.json({ bookings: [] });
    return empty();
  });
  visit('/bookings');
  await waitFor(() =>
    expect(
      calls.some((r) => new URL(r.url).pathname === '/api/bookings/me'),
    ).toBe(true),
  );
  fireEvent.click(screen.getByRole('button', { name: signOut }));
  await screen.findByRole('button', { name: signIn });
  submit(signIn);
  await screen.findByRole('heading', { name: events });
  fireEvent.click(screen.getByRole('link', { name: /my bookings/i }));
  await screen.findByText(/no bookings yet/i);
  resolve(
    Response.json({
      bookings: [
        {
          id: crypto.randomUUID(),
          eventId: crypto.randomUUID(),
          tickets: 1,
          totalPriceMinor: '12345',
          status: 'confirmed',
          bookedAt: '2026-01-01T00:00:00Z',
          cancelledAt: null,
        },
      ],
    }),
  );
  await pending;
  await new Promise((done) => setTimeout(done, 0));
  expect(screen.queryByText('₹123.45')).toBeNull();
  expect(screen.queryByRole('link', { name: /box office/i })).toBeNull();
  expect(screen.getByText(/no bookings yet/i)).toBeTruthy();
});

test('a restored customer submits a booking with the expected account header and no bearer credential', async () => {
  const session = identity();
  const calls = browserApi((path) => {
    if (path === sessionPath) return Response.json(session);
    if (path === '/api/events') return Response.json({ events: [concert] });
    if (path === bookPath)
      return Response.json({ booking: reservation }, { status: 201 });
    if (path === '/api/bookings/me')
      return Response.json({ bookings: [reservation] });
    return anonymous();
  });
  visit('/events');
  fireEvent.click(await screen.findByRole('button', { name: /^book\b/i }));
  fireEvent.click(screen.getByRole('button', { name: /increase/i }));
  fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }));
  await screen.findByText(/confirmed/i);
  const posts = calls.filter((request) => request.method === 'POST');
  expect(posts).toHaveLength(1);
  expect(posts[0].headers.get('X-Counterfoil')).toBe(session.user.id);
  expect(posts[0].headers.has('Authorization')).toBe(false);
  expect(posts[0].credentials).not.toBe('omit');
  expect(await posts[0].json()).toEqual({ tickets: 2 });
});

test('a hidden administrator tab discards private content on an account change notification', async () => {
  let current = identity('admin');
  browserApi((path) =>
    path === sessionPath ? Response.json(current) : empty(),
  );
  visit('/admin');
  await screen.findByRole('heading', { name: /inventory ledger/i });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  current = identity('customer');
  const channel = new BroadcastChannel('counterfoil-session');
  try {
    channel.postMessage('changed');
    await screen.findByText(/active account changed/i);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(
      screen.queryByRole('heading', { name: /inventory ledger/i }),
    ).toBeNull();
    expect(location.pathname).toBe('/login');
  } finally {
    channel.close();
  }
});

test.each([false, true])(
  'a rate limit explains how to recover without replaying credentials (register %s)',
  async (registering) => {
    const calls = browserApi((path) =>
      path === sessionPath
        ? anonymous()
        : Response.json(
            { error: 'Too many attempts' },
            { status: 429, headers: { 'Retry-After': '90' } },
          ),
    );
    visit(registering ? '/register' : '/login');
    await screen.findByLabelText(/email/i);
    submit(registering ? /create account/i : signIn);
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /too many.*try again.*90 seconds/i,
    );
    expect(calls.filter((r) => r.method === 'POST')).toHaveLength(1);
  },
);
