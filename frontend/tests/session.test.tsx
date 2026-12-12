import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../src/App';

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

function submit() {
  fireEvent.change(screen.getByLabelText(/email/i), {
    target: { value: 'visitor@example.test' },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: crypto.randomUUID() },
  });
  fireEvent.click(
    screen.getByRole('button', { name: /sign in|create account/i }),
  );
}

test('registration returns customers to sign in without granting a session', async () => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (url !== '/api/auth/register' || 'role' in body)
      return new Response(null, { status: 400 });
    return Response.json(
      {
        user: { id: crypto.randomUUID(), email: body.email, role: 'customer' },
      },
      { status: 201 },
    );
  });
  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: /create account/i }));
  submit();
  expect(await screen.findByText(/account created/i)).toBeTruthy();
  expect(screen.getByRole('button', { name: /sign in/i })).toBeTruthy();
});

test('rejected credentials leave a retryable form with a safe error', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({ error: 'Invalid credentials' }, { status: 401 }),
  );
  render(<App />);
  submit();
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /incorrect|invalid/i,
  );
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: /sign in/i })
      .disabled,
  ).toBe(false);
});

function signIn(events: () => Promise<Response>) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    role: 'customer',
    sub: crypto.randomUUID(),
    iat: now,
    exp: now + 3600,
    iss: 'event-booking-api',
    aud: 'event-booking-client',
  };
  const token = 'header.' + btoa(JSON.stringify(claims)) + '.test';
  vi.stubGlobal('fetch', async (url: string) =>
    url === '/api/auth/login' ? Response.json({ token }) : events(),
  );
  render(<App />);
  submit();
}

test('an inventory failure can be retried and is distinct from an empty programme', async () => {
  let offline = true;
  signIn(async () =>
    offline
      ? new Response(null, { status: 500 })
      : Response.json({ events: [] }),
  );
  expect(await screen.findByRole('alert')).toBeTruthy();
  offline = false;
  fireEvent.click(screen.getByRole('button', { name: /try again/i }));
  expect(await screen.findByText(/no upcoming events/i)).toBeTruthy();
});

test('a rejected session sends the visitor back to sign in', async () => {
  signIn(async () => new Response(null, { status: 401 }));
  expect(await screen.findByText(/session expired/i)).toBeTruthy();
  expect(screen.getByRole('button', { name: /sign in/i })).toBeTruthy();
});

test('shows loading, then a sold-out ticket on the next IST day and removes it on logout', async () => {
  let finish!: (response: Response) => void;
  signIn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  expect(await screen.findByText(/loading events/i)).toBeTruthy();
  finish(
    Response.json({
      events: [
        {
          id: crypto.randomUUID(),
          name: 'Late show',
          venue: 'Studio',
          category: 'Film',
          eventCode: 'FILM-01',
          startsAt: '2099-03-31T20:00:00.000Z',
          ticketPriceMinor: 0,
          capacity: 30,
          availableSeats: 0,
        },
      ],
    }),
  );
  expect(await screen.findByText(/sold out/i)).toBeTruthy();
  expect(screen.getByText(/1:30 am/i)).toBeTruthy();
  expect(screen.getByText(/apr 2099/i)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
  expect(screen.queryByText('Late show')).toBeNull();
  expect(screen.getByLabelText(/email/i)).toBeTruthy();
});

test('registration moves focus to its heading and links validation to the invalid field', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: /create account/i }));
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: /create account/i }),
  );
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));
  const email = screen.getByLabelText(/email/i);
  expect(document.activeElement).toBe(email);
  expect(email.getAttribute('aria-describedby')).toBe(
    screen.getByRole('alert').id,
  );
});
