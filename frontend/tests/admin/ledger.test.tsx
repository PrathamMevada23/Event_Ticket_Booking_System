import { fireEvent, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import {
  button,
  content,
  enter,
  error,
  inventory,
  jazz,
  ledgerRow,
  login,
  office,
  start,
  pendingResponse,
} from './fixture';

test('an administrator can navigate to the upcoming ledger with authenticated event data', async () => {
  const { reads } = await enter();
  expect(
    screen.getByRole('link', { name: office, current: 'page' }),
  ).toBeTruthy();
  const row = await screen.findByRole('article', {
    name: /Monsoon Jazz Night/i,
  });
  expect(screen.getByText(/upcoming/i)).toBeTruthy();
  expect(reads).toContain('/api/events');
  for (const detail of [
    'EV-0042',
    'Live music',
    'Riverfront Hall',
    '14 Feb 2099',
    '12:15 AM IST',
    '₹750.25',
  ])
    expect(content(row)).toContain(detail);
  for (const name of [/edit/i, /add seats/i, /delete/i])
    expect(within(row).getByRole('button', { name })).toBeTruthy();
});

test('a direct admin URL cannot expose privileged controls before sign-in or to a customer', async () => {
  history.replaceState(null, '', '/admin');
  const { reads, writes } = start({ role: 'customer' });
  function noAccess() {
    expect(screen.queryByRole('link', { name: office })).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: /create event|new event|edit|delete|add seats/i,
      }),
    ).toBeNull();
  }
  noAccess();
  expect(reads).toHaveLength(0);
  await login();
  await screen.findByRole('heading', { name: jazz.name });
  noAccess();
  expect(writes).toHaveLength(0);
});

test('signing out of the ledger clears the event and administrator navigation', async () => {
  await enter();
  await screen.findByRole('article', { name: /Monsoon Jazz Night/i });
  fireEvent.click(button(/sign out/i));
  await screen.findByRole('button', { name: /sign in/i });
  expect(screen.queryByText(jazz.name)).toBeNull();
  expect(screen.queryByRole('link', { name: office })).toBeNull();
});

test('loading and an empty upcoming ledger are distinct and creation remains reachable', async () => {
  const pending = pendingResponse();
  await enter({ read: () => pending.promise });
  expect(
    await screen.findByText(/loading.*(ledger|inventory|upcoming)/i),
  ).toBeTruthy();
  expect(screen.queryByText(/no upcoming/i)).toBeNull();
  pending.resolve(Response.json({ events: [] }));
  await screen.findByText(/no upcoming/i);
  expect(button(/new event|create event/i).disabled).toBe(false);
  expect(screen.queryByRole('article')).toBeNull();
});

test('invalid inventory is rejected and a read retry recovers the ledger', async () => {
  let invalid = true;
  await enter({
    read: () =>
      Response.json({
        events: [invalid ? { ...jazz, availableSeats: 201 } : jazz],
      }),
  });
  await screen.findByRole('alert');
  expect(screen.queryByRole('article')).toBeNull();
  invalid = false;
  fireEvent.click(button(/retry|try again/i));
  inventory(
    await screen.findByRole('article', { name: /Monsoon Jazz Night/i }),
    '200',
    '158',
    '42',
  );
});

test('a failed read offers a retry without reporting an empty ledger', async () => {
  let offline = true;
  await enter({
    read: () =>
      offline
        ? error(500, 'Event request failed')
        : Response.json({ events: [jazz] }),
  });
  await screen.findByRole('alert');
  expect(screen.queryByText(/no upcoming/i)).toBeNull();
  offline = false;
  fireEvent.click(button(/retry|try again/i));
  await screen.findByRole('article', { name: /Monsoon Jazz Night/i });
});

test.each([
  [200, 42, '158'],
  [200, 200, '0'],
  [200, 0, '200'],
  [0, 0, '0'],
] as const)(
  'capacity %i with %i available shows current reservations and an accessible non-selectable roll',
  async (capacity, availableSeats, reserved) => {
    await enter({ events: [{ ...jazz, capacity, availableSeats }] });
    const row = await screen.findByRole('article', {
      name: /Monsoon Jazz Night/i,
    });
    inventory(row, String(capacity), reserved, String(availableSeats));
    const roll = within(row).getByRole('img', {
      name: new RegExp(
        availableSeats + ' (of|/) ' + capacity + ' available',
        'i',
      ),
    });
    expect(row.outerHTML).not.toMatch(/NaN|Infinity|tickets sold/i);
    expect(roll.querySelector('input,button,[tabindex]')).toBeNull();
  },
);

test('the ticket roll has bounded markup as capacity grows and keeps exact Indian grouping', async () => {
  const large = {
    ...jazz,
    id: crypto.randomUUID(),
    name: 'Film Club',
    eventCode: 'EV-0043',
    capacity: 100000,
    availableSeats: 40000,
  };
  await enter({ events: [jazz, large] });
  const row = await screen.findByRole('article', { name: /Film Club/i });
  inventory(row, '1,00,000', '60,000', '40,000');
  const size = (node: HTMLElement) =>
    within(node)
      .getByRole('img', { name: /available/i })
      .querySelectorAll('*').length;
  expect(size(row)).toBe(size(ledgerRow()));
  expect(size(row)).toBeLessThan(100);
});
