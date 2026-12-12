import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ProgrammeEvent } from '../../src/lib/api';
import { expect, test } from 'vitest';
import {
  change,
  content,
  create,
  edit,
  enter,
  error,
  inventory,
  jazz,
  ledgerRow,
  open,
  path,
  pendingResponse,
  remove,
} from './fixture';

// A follow-up GET must reflect the same committed change as the write.
function mutation(
  before: ProgrammeEvent[],
  after: ProgrammeEvent[],
  response: Response | Promise<Response>,
) {
  let events = before;
  return {
    read: () => Response.json({ events }),
    write: async () => {
      const result = await response;
      events = after;
      return result;
    },
  };
}
const fields = {
  code: /event code/i,
  name: /event name/i,
  venue: /venue/i,
  category: /category/i,
  start: /start.*ist/i,
  price: /price/i,
  capacity: /capacity/i,
};
const values = {
  code: 'EV-88',
  name: 'Cinema Club',
  venue: 'Studio One',
  category: 'Cinema',
  start: '2099-03-01T00:05',
  price: '1.15',
  capacity: '0',
};
const created = {
  id: crypto.randomUUID(),
  eventCode: 'EV-88',
  name: 'Cinema Club',
  venue: 'Studio One',
  category: 'Cinema',
  startsAt: '2099-02-28T18:35:00.000Z',
  ticketPriceMinor: 115,
  capacity: 0,
  availableSeats: 0,
};
const saved = /save|update event/i;
async function draft() {
  const form = await open(create);
  for (const key of Object.keys(fields) as (keyof typeof fields)[])
    change(form.getByLabelText(fields[key]), values[key]);
  return form;
}

test('creation crosses midnight in IST, transmits exact paise, and accepts zero capacity', async () => {
  const { writes } = await enter(
    mutation([], [created], Response.json({ event: created }, { status: 201 })),
  );
  const form = await draft();
  fireEvent.click(form.getByRole('button', { name: /create|save/i }));
  const row = await screen.findByRole('article', { name: /Cinema Club/i });
  inventory(row, '0', '0', '0');
  expect(content(row)).toContain('₹1.15');
  expect(writes).toEqual([
    {
      method: 'POST',
      path: '/api/events',
      body: {
        eventCode: 'EV-88',
        name: 'Cinema Club',
        venue: 'Studio One',
        category: 'Cinema',
        startsAt: '2099-02-28T18:35:00.000Z',
        ticketPriceMinor: 115,
        capacity: 0,
      },
    },
  ]);
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('invalid event fields block creation without discarding the rest of the draft', async () => {
  const { writes } = await enter();
  const form = await draft();
  const submit = form.getByRole('button', { name: /create|save/i });
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    const invalid = {
      code: ['  '],
      name: [' '],
      category: [' '],
      venue: [' '],
      start: [''],
      price: ['', '-1', '0.001', '21474836.48'],
      capacity: ['', '-1', '1.5', '2147483648'],
    };
    const input = form.getByLabelText<HTMLInputElement>(fields[key]);
    for (const value of invalid[key]) {
      change(input, value);
      fireEvent.click(submit);
      expect(
        input.getAttribute('aria-invalid') === 'true' || !input.validity.valid,
        key + ' ' + value,
      ).toBe(true);
      expect(writes).toHaveLength(0);
    }
    change(input, values[key]);
  }
  expect(form.getByLabelText<HTMLInputElement>(fields.name).value).toBe(
    values.name,
  );
});

test('duplicate event code is recoverable without clearing a valid draft', async () => {
  const { writes } = await enter({
    write: () => error(409, 'Event code already exists'),
  });
  const form = await draft();
  fireEvent.click(form.getByRole('button', { name: /create|save/i }));
  expect(content(await form.findByRole('alert'))).toMatch(
    /code.*(exists|taken|use|duplicate)/i,
  );
  expect(form.getByLabelText<HTMLInputElement>(fields.venue).value).toBe(
    'Studio One',
  );
  expect(writes).toHaveLength(1);
  expect(screen.queryByRole('article', { name: /Cinema Club/i })).toBeNull();
});

test('edit preloads IST and decimal price, omits inventory and preserves simultaneous bookings', async () => {
  const updated = {
    ...jazz,
    venue: 'New Hall',
    ticketPriceMinor: 0,
    availableSeats: 41,
  };
  const { writes } = await enter(
    mutation([jazz], [updated], Response.json({ event: updated })),
  );
  const form = await open(edit);
  expect(form.getByLabelText<HTMLInputElement>(fields.start).value).toBe(
    '2099-02-14T00:15',
  );
  expect(form.getByLabelText<HTMLInputElement>(fields.price).value).toBe(
    '750.25',
  );
  expect(
    form.queryByLabelText(/capacity|available seats|reserved/i),
  ).toBeNull();
  change(form.getByLabelText(fields.venue), 'New Hall');
  change(form.getByLabelText(fields.price), '0');
  fireEvent.click(form.getByRole('button', { name: saved }));
  await waitFor(() => expect(content(ledgerRow())).toContain('New Hall'));
  expect(writes).toEqual([
    { method: 'PUT', path, body: { venue: 'New Hall', ticketPriceMinor: 0 } },
  ]);
  inventory(ledgerRow(), '200', '159', '41');
});

test('rescheduling with booking history explains the conflict and keeps the confirmed date', async () => {
  const { writes } = await enter({
    events: [{ ...jazz, availableSeats: 200 }],
    write: () =>
      error(
        409,
        'The start time cannot change once an event has booking history',
      ),
  });
  const form = await open(edit);
  change(form.getByLabelText(fields.start), '2099-03-01T00:05');
  fireEvent.click(form.getByRole('button', { name: saved }));
  expect(content(await form.findByRole('alert'))).toMatch(
    /booking history|bookings/i,
  );
  expect(writes).toEqual([
    { method: 'PUT', path, body: { startsAt: created.startsAt } },
  ]);
  expect(content(ledgerRow())).toContain('14 Feb 2099');
});

test('delete identifies the target, permits backing out, and only removes it after a bodyless 204', async () => {
  const pending = pendingResponse();
  const { writes } = await enter(mutation([created], [], pending.promise));
  const prompt = await open(remove);
  expect(prompt.getByText(/Cinema Club/i)).toBeTruthy();
  fireEvent.click(prompt.getByRole('button', { name: /cancel|keep/i }));
  expect(writes).toHaveLength(0);
  const confirm = await open(remove);
  fireEvent.click(confirm.getByRole('button', { name: remove }));
  await waitFor(() =>
    expect(writes).toEqual([
      { method: 'DELETE', path: '/api/events/' + created.id, body: null },
    ]),
  );
  expect(ledgerRow(/Cinema Club/i)).toBeTruthy();
  pending.resolve(new Response(null, { status: 204 }));
  await screen.findByText(/no upcoming/i);
  expect(screen.queryByRole('article')).toBeNull();
});

test('even fully available inventory can have cancelled booking history that blocks deletion', async () => {
  const { writes } = await enter({
    events: [{ ...jazz, availableSeats: 200 }],
    write: () => error(409, 'An event with booking history cannot be deleted'),
  });
  const confirm = await open(remove);
  fireEvent.click(confirm.getByRole('button', { name: remove }));
  expect(content(await screen.findByRole('alert'))).toMatch(
    /booking history|bookings/i,
  );
  inventory(ledgerRow(), '200', '0', '200');
  expect(writes).toHaveLength(1);
});

test.each([
  ['create', 'POST', '/api/events'],
  ['edit', 'PUT', path],
  ['delete', 'DELETE', '/api/events/' + created.id],
] as const)(
  'a lost %s response warns the operator and prevents blind resubmission',
  async (action, method, target) => {
    const { writes } = await enter({
      events: action === 'delete' ? [created] : [jazz],
      write: () => Promise.reject(new TypeError('Lost response')),
    });
    const form =
      action === 'create'
        ? await draft()
        : await open(action === 'edit' ? edit : remove);
    if (action === 'edit')
      change(form.getByLabelText(fields.venue), 'New Hall');
    const submit = form.getByRole<HTMLButtonElement>('button', {
      name:
        action === 'delete'
          ? remove
          : action === 'edit'
            ? saved
            : /create|save/i,
    });
    fireEvent.click(submit);
    const alert = await screen.findByRole('alert');
    expect(content(alert)).toMatch(
      /verify|uncertain|couldn.t confirm|may have/i,
    );
    expect(content(alert)).toMatch(/check|refresh|reload|review/i);
    expect(submit.isConnected && !submit.disabled).toBe(false);
    expect(writes).toEqual([expect.objectContaining({ method, path: target })]);
  },
);

test('rescheduling the second event targets its UUID and leaves the first row untouched', async () => {
  const changed = { ...created, startsAt: '2099-03-02T16:30:00.000Z' };
  const { writes } = await enter(
    mutation(
      [jazz, created],
      [jazz, changed],
      Response.json({ event: changed }),
    ),
  );
  const second = within(
    await screen.findByRole('article', { name: /Cinema Club/i }),
  );
  fireEvent.click(second.getByRole('button', { name: edit }));
  const form = within(await screen.findByRole('dialog', { name: edit }));
  change(form.getByLabelText(fields.start), '2099-03-02T22:00');
  fireEvent.click(form.getByRole('button', { name: saved }));
  await waitFor(() =>
    expect(content(ledgerRow(/Cinema Club/i))).toMatch(
      /2 Mar 2099.*10:00 PM IST/,
    ),
  );
  expect(writes).toEqual([
    {
      method: 'PUT',
      path: '/api/events/' + created.id,
      body: { startsAt: '2099-03-02T16:30:00.000Z' },
    },
  ]);
  inventory(ledgerRow(), '200', '158', '42');
});
