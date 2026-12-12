import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, vi } from 'vitest';
import { App } from '../../src/App';
import type { ProgrammeEvent } from '../../src/lib/api';

export const jazz: ProgrammeEvent = {
  id: crypto.randomUUID(),
  eventCode: 'EV-0042',
  name: 'Monsoon Jazz Night',
  venue: 'Riverfront Hall',
  category: 'Live music',
  startsAt: '2099-02-13T18:45:00.000Z',
  ticketPriceMinor: 75025,
  capacity: 200,
  availableSeats: 42,
};
export const path = '/api/events/' + jazz.id;
export const error = (status: number, message: string) =>
  Response.json({ error: message }, { status });
type Handler = () => Response | Promise<Response>;
type Options = {
  events?: ProgrammeEvent[];
  read?: Handler;
  write?: Handler;
  role?: 'admin' | 'customer';
};
type Write = { method: string; path: string; body: unknown };
afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

export function start({
  events = [jazz],
  read,
  write,
  role = 'admin',
}: Options = {}) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    sub: crypto.randomUUID(),
    role,
    iat: now,
    exp: now + 3600,
    iss: 'event-booking-api',
    aud: 'event-booking-client',
  };
  const token = 'header.' + btoa(JSON.stringify(claims)) + '.test';
  const writes: Write[] = [];
  const reads: string[] = [];
  vi.stubGlobal(
    'fetch',
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(
        typeof input === 'string' ? new URL(input, location.href) : input,
        init,
      );
      const url = new URL(req.url);
      if (url.origin !== location.origin) throw new Error('Unexpected origin');
      if (req.method === 'POST' && url.pathname === '/api/auth/login')
        return Response.json({ token });
      const authorized = req.headers.get('Authorization') === 'Bearer ' + token;
      if (req.method === 'GET') {
        reads.push(url.pathname + url.search);
        if (!authorized) return error(401, 'Unauthorized');
        if (url.pathname === '/api/events')
          return read?.() ?? Response.json({ events });
        return error(404, 'Unexpected read');
      }
      const attempt: Write = {
        method: req.method,
        path: url.pathname + url.search,
        body: null,
      };
      writes.push(attempt);
      if (!authorized) return error(401, 'Unauthorized');
      if (req.body) {
        if (!req.headers.get('Content-Type')?.startsWith('application/json'))
          return error(400, 'Invalid event input');
        attempt.body = await req.json();
      }
      if (role !== 'admin') return error(403, 'Forbidden');
      return write?.() ?? error(500, 'Unexpected write');
    },
  );
  render(<App />);
  return { writes, reads };
}

export function change(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}
export const button = (name: RegExp) =>
  screen.getByRole<HTMLButtonElement>('button', { name });
export const office = /box office|inventory ledger|admin/i;
export async function login() {
  change(screen.getByLabelText(/email/i), 'desk@example.test');
  change(screen.getByLabelText(/^password$/i), crypto.randomUUID());
  fireEvent.click(button(/sign in/i));
  await screen.findByRole('button', { name: /sign out/i });
}
export async function enter(options?: Options) {
  const calls = start(options);
  await login();
  const link = screen.queryByRole('link', { name: office });
  if (link && !link.hasAttribute('aria-current')) fireEvent.click(link);
  return calls;
}
export async function open(action: RegExp) {
  const trigger = await screen.findByRole('button', { name: action });
  fireEvent.click(trigger);
  return within(await screen.findByRole('dialog', { name: action }));
}
export const add = /add seats/i;
export const edit = /edit event/i;
export const create = /new event|create event/i;
export const remove = /delete/i;
export const ledgerRow = (name: RegExp = /Monsoon Jazz Night/i) =>
  screen.getByRole('article', { name });
export function content(node: HTMLElement) {
  return node.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}
export function inventory(
  node: HTMLElement,
  capacity: string,
  reserved: string,
  available: string,
) {
  const text = content(node);
  for (const [label, value] of Object.entries({
    capacity,
    reserved,
    available,
  })) {
    expect(text).toMatch(
      new RegExp(label + '(?: seats)?[ :]*' + value + '(?![0-9,])', 'i'),
    );
  }
}

export function pendingResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
