import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../src/App';

afterEach(() => {
  vi.unstubAllGlobals();
});

function customerToken() {
  const iat = Math.floor(Date.now() / 1000);
  const claims = {
    sub: crypto.randomUUID(),
    role: 'customer',
    iss: 'event-booking-api',
    aud: 'event-booking-client',
    iat,
    exp: iat + 3600,
  };
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode(claims)}.test`;
}

test('signing in opens the protected programme with the current price and seat count', async () => {
  const email = 'reader@example.test';
  const password = crypto.randomUUID();
  const token = customerToken();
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
        const body = await request.json();
        if (body.email === email && body.password === password)
          return Response.json({ token });
      }
      if (
        url.pathname === '/api/events' &&
        request.method === 'GET' &&
        request.headers.get('Authorization') === `Bearer ${token}`
      ) {
        return Response.json({ events: [event] });
      }
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    },
  );

  render(<App />);
  fireEvent.change(screen.getByLabelText(/email/i), {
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
