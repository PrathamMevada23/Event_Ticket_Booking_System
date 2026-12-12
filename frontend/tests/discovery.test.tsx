import { cookieClient } from './browser-session';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../src/App';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('signing in opens the protected programme with the current price and seat count', async () => {
  const email = 'reader@example.test';
  const password = crypto.randomUUID();
  const client = cookieClient();
  const event = {
    id: crypto.randomUUID(),
    eventCode: 'CF-019',
    name: 'Riverside Quartet',
    category: 'Music',
    venue: 'Town Hall',
    startsAt: '2099-02-14T14:00:00.000Z',
    ticketPriceMinor: 125050,
    capacity: 120,
    availableSeats: 17,
  };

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

      if (url.pathname === '/api/auth/login' && request.method === 'POST') {
        const body = await request.clone().json();
        if (body.email !== email || body.password !== password)
          return new Response(null, { status: 401 });
      }
      const auth = client.auth(request);
      if (auth) return auth;
      if (
        url.pathname === '/api/events' &&
        request.method === 'GET' &&
        client.authorized(request)
      ) {
        return Response.json({ events: [event] });
      }
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    },
  );

  render(<App />);
  fireEvent.change(await screen.findByLabelText(/email/i), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: /sign in|log in/i }));

  expect(
    await screen.findByRole('heading', { name: 'Riverside Quartet' }),
  ).toBeTruthy();
  expect(screen.getByText(/₹1,250\.50/)).toBeTruthy();
  expect(screen.getByText(/17 of 120 (left|available)/i)).toBeTruthy();
});
