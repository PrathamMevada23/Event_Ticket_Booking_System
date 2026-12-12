import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import {
  add,
  button,
  change,
  content,
  enter,
  error,
  inventory,
  jazz,
  ledgerRow,
  open,
  path,
  pendingResponse,
} from './fixture';

const quantity = /additional seats|seats to add/i;
const confirm = /confirm|add seats/i;
async function extension() {
  const desk = await open(add);
  const seats = desk.getByLabelText<HTMLInputElement>(quantity);
  const submit = desk.getByRole<HTMLButtonElement>('button', { name: confirm });
  change(seats, '5');
  return { desk, seats, submit };
}

test('extension preview separates projected capacity and availability from the ledger and can be discarded', async () => {
  const { writes } = await enter();
  const { desk, seats } = await extension();
  const preview = () => content(screen.getByRole('dialog'));
  expect(preview()).toMatch(/current capacity\s*200/i);
  expect(preview()).toMatch(/projected capacity\s*205/i);
  expect(preview()).toMatch(/projected availab\w*( seats)?\s*47/i);
  change(seats, '8');
  expect(preview()).toMatch(/projected capacity\s*208/i);
  expect(preview()).toMatch(/projected availab\w*( seats)?\s*50/i);
  inventory(ledgerRow(), '200', '158', '42');
  fireEvent.click(desk.getByRole('button', { name: /close/i }));
  expect(writes).toHaveLength(0);
  expect(screen.queryByRole('dialog')).toBeNull();
  inventory(ledgerRow(), '200', '158', '42');
});

test('one seat addition waits for authoritative availability after a concurrent reservation', async () => {
  const pending = pendingResponse();
  const event = { ...jazz, capacity: 205, availableSeats: 44 };
  let committed = false;
  const { writes } = await enter({
    read: () => Response.json({ events: [committed ? event : jazz] }),
    write: () => pending.promise,
  });
  const { submit } = await extension();
  fireEvent.click(submit);
  fireEvent.click(submit);
  await waitFor(() =>
    expect(writes).toEqual([
      { method: 'POST', path: path + '/add-seats', body: { seats: 5 } },
    ]),
  );
  expect(submit.disabled).toBe(true);
  inventory(ledgerRow(), '200', '158', '42');
  committed = true;
  pending.resolve(Response.json({ event }));
  await waitFor(() => inventory(ledgerRow(), '205', '161', '44'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(writes).toHaveLength(1);
});

test('invalid, fractional and overflowing additions are blocked and the exact remaining headroom is accepted', async () => {
  let event = { ...jazz, capacity: 2147483642 };
  const { writes } = await enter({
    read: () => Response.json({ events: [event] }),
    write: () => {
      event = { ...jazz, capacity: 2147483647, availableSeats: 47 };
      return Response.json({ event });
    },
  });
  const { seats, submit } = await extension();
  for (const value of ['', '0', '-1', '1.5', '6', '2147483648']) {
    change(seats, value);
    fireEvent.click(submit);
    expect(
      seats.getAttribute('aria-invalid') === 'true' || !seats.validity.valid,
      value,
    ).toBe(true);
    expect(writes).toHaveLength(0);
  }
  change(seats, '5');
  fireEvent.click(submit);
  await waitFor(() =>
    inventory(ledgerRow(), '2,14,74,83,647', '2,14,74,83,600', '47'),
  );
  expect(writes).toHaveLength(1);
});

test('a concurrent capacity overflow explains the server rejection without committing the preview', async () => {
  const { writes } = await enter({
    write: () =>
      error(400, 'The seat addition exceeds the maximum event capacity'),
  });
  const { submit } = await extension();
  fireEvent.click(submit);
  expect(content(await screen.findByRole('alert'))).toMatch(/capacity|limit/i);
  inventory(ledgerRow(), '200', '158', '42');
  expect(writes).toHaveLength(1);
});

test('a missing event can be reconciled from the upcoming list without resubmitting', async () => {
  let missing = false;
  const { writes } = await enter({
    read: () => Response.json({ events: missing ? [] : [jazz] }),
    write: () => error(404, 'Event not found'),
  });
  const { submit } = await extension();
  missing = true;
  fireEvent.click(submit);
  expect(content(await screen.findByRole('alert'))).toMatch(
    /no longer|not found|missing/i,
  );
  const refresh = screen.queryByRole('button', {
    name: /refresh|check ledger|reload/i,
  });
  if (refresh) fireEvent.click(refresh);
  await screen.findByText(/no upcoming/i);
  expect(writes).toHaveLength(1);
});

test('401 during a mutation ends the session and removes privileged data', async () => {
  await enter({ write: () => error(401, 'Unauthorized') });
  const { submit } = await extension();
  fireEvent.click(submit);
  await screen.findByRole('button', { name: /sign in/i });
  expect(screen.getByText(/expired/i)).toBeTruthy();
  expect(screen.queryByText(jazz.name)).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('403 reports access denial instead of a capacity error or successful addition', async () => {
  const { writes } = await enter({ write: () => error(403, 'Forbidden') });
  const { submit } = await extension();
  fireEvent.click(submit);
  expect(content(await screen.findByRole('alert'))).toMatch(
    /permission|denied|forbidden|access/i,
  );
  expect(screen.queryByText(/seats added/i)).toBeNull();
  expect(writes).toHaveLength(1);
});

test.each([
  ['lost response', () => Promise.reject(new TypeError('Offline'))],
  ['server failure', () => error(500, 'Event request failed')],
  [
    'impossible inventory',
    () =>
      Response.json({ event: { ...jazz, capacity: 205, availableSeats: 206 } }),
  ],
  [
    'another event',
    () =>
      Response.json({
        event: {
          ...jazz,
          id: crypto.randomUUID(),
          capacity: 205,
          availableSeats: 47,
        },
      }),
  ],
] as const)(
  'uncertain addition (%s) requires checking server inventory without automatic replay',
  async (_, failure) => {
    const updated = { ...jazz, capacity: 205, availableSeats: 46 };
    let committed = false;
    const { writes } = await enter({
      read: () => Response.json({ events: [committed ? updated : jazz] }),
      write: () => {
        committed = true;
        return failure();
      },
    });
    const { submit } = await extension();
    fireEvent.click(submit);
    expect(content(await screen.findByRole('alert'))).toMatch(
      /verify|uncertain|couldn.t confirm|may have/i,
    );
    expect(writes).toHaveLength(1);
    expect(submit.isConnected && !submit.disabled).toBe(false);
    fireEvent.click(button(/check (inventory|ledger)|refresh|reload/i));
    await waitFor(() => inventory(ledgerRow(), '205', '159', '46'));
    expect(writes).toHaveLength(1);
  },
);
