import { fireEvent, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import {
  button,
  concert,
  enterProgramme,
  openArchive,
  reservation,
} from './fixture';

test('a preflight seat reduction explains the original request before accepting a smaller quantity', async () => {
  let remaining = 3;
  await enterProgramme({
    events: () => [{ ...concert, availableSeats: remaining }],
  });
  fireEvent.click(button(/^book\b/i));
  fireEvent.click(button(/increase/i));
  remaining = 1;
  fireEvent.click(button(/confirm booking/i));
  const warning = await screen.findByRole('alert');
  expect(warning.textContent).toMatch(/requested 2/i);
  expect(warning.textContent).toMatch(
    /1 (ticket |seat )?(remains|left|available)/i,
  );
  expect(screen.queryByRole('button', { name: /confirm booking/i })).toBeNull();
});

test('the cancellation prompt identifies the exact reservation and leaves other bookings alone', async () => {
  const another = {
    ...reservation,
    id: crypto.randomUUID(),
    tickets: 1,
    totalPriceMinor: '75000',
  };
  await enterProgramme({
    history: () => Response.json({ bookings: [reservation, another] }),
  });
  openArchive();
  fireEvent.click(
    (await screen.findAllByRole('button', { name: /cancel booking/i }))[1],
  );
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText(new RegExp(another.id))).toBeTruthy();
  expect(dialog.getByText(/₹750/)).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: /keep booking/i }));
  expect(
    screen.getAllByRole('button', { name: /cancel booking/i }),
  ).toHaveLength(2);
});

test('a lost cancellation response refreshes the status without issuing another cancellation', async () => {
  let requests = 0;
  await enterProgramme({
    history: () =>
      Response.json({
        bookings: [
          requests
            ? {
                ...reservation,
                status: 'cancelled',
                cancelledAt: '2026-12-12T12:00:00.000Z',
              }
            : reservation,
        ],
      }),
    cancel: () => {
      requests++;
      throw new TypeError('Disconnected');
    },
  });
  openArchive();
  fireEvent.click(
    await screen.findByRole('button', { name: /cancel booking/i }),
  );
  fireEvent.click(button(/confirm cancellation/i));
  expect(await screen.findByText(/couldn’t verify cancellation/i)).toBeTruthy();
  fireEvent.click(button(/return to my bookings/i));
  expect(await screen.findByText(/^cancelled$/i)).toBeTruthy();
  expect(requests).toBe(1);
});

test('typed quantities reject fractions, zero and overselling, and calculate large totals exactly', async () => {
  await enterProgramme({
    events: () => [
      {
        ...concert,
        capacity: 10000001,
        availableSeats: 10000001,
        ticketPriceMinor: 1000000001,
      },
    ],
  });
  fireEvent.click(button(/^book\b/i));
  const input = screen.getByLabelText(/ticket quantity/i);
  for (const value of ['0', '1.5', '10000002']) {
    fireEvent.change(input, { target: { value } });
    expect(button(/confirm booking/i).disabled).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  }
  fireEvent.change(input, { target: { value: '10000001' } });
  expect(button(/confirm booking/i).disabled).toBe(false);
  expect(screen.getByText(/₹10,00,00,01,01,00,000\.01/)).toBeTruthy();
});
