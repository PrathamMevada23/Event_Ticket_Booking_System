import { fireEvent, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import {
  button,
  concert,
  enterProgramme,
  openArchive,
  reservation,
} from './fixture';

test('My Bookings preserves the historical total and exposes the full reference in booking details', async () => {
  await enterProgramme({
    history: () => Response.json({ bookings: [reservation] }),
  });
  openArchive();
  expect(await screen.findByText(/₹1,500\.25/)).toBeTruthy();
  fireEvent.click(button(/booking details/i));
  expect(await screen.findByText(new RegExp(reservation.id, 'i'))).toBeTruthy();
  expect(screen.getByText(/2 tickets/i)).toBeTruthy();
});

test('history remains identifiable without upcoming event metadata or a cancellable event', async () => {
  const eventId = crypto.randomUUID();
  await enterProgramme({
    history: () => Response.json({ bookings: [{ ...reservation, eventId }] }),
  });
  openArchive();
  expect(await screen.findByText(new RegExp(eventId, 'i'))).toBeTruthy();
  expect(screen.getByText(/₹1,500\.25/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^cancel/i })).toBeNull();
});

test('cancellation requires confirmation and keeps the price and cancelled record while releasing seats', async () => {
  let cancellations = 0;
  const cancelled = {
    ...reservation,
    status: 'cancelled',
    cancelledAt: '2026-12-12T12:00:00.000Z',
  };
  await enterProgramme({
    events: () => [{ ...concert, availableSeats: cancellations ? 5 : 3 }],
    history: () =>
      Response.json({ bookings: [cancellations ? cancelled : reservation] }),
    cancel: () => {
      cancellations++;
      return Response.json({ booking: cancelled });
    },
  });
  openArchive();
  fireEvent.click(await screen.findByRole('button', { name: /^cancel\b/i }));
  const dialog =
    screen.queryByRole('alertdialog') ?? screen.getByRole('dialog');
  expect(dialog.textContent).toMatch(/release|return/i);
  expect(cancellations).toBe(0);
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: /confirm cancellation|yes,? cancel|cancel booking/i,
    }),
  );
  expect(await screen.findByText(/^cancelled$/i)).toBeTruthy();
  expect(screen.getByText(/₹1,500\.25/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^cancel\b/i })).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: /events|programme/i }));
  expect(await screen.findByText(/5 of 50 left/i)).toBeTruthy();
  expect(cancellations).toBe(1);
});

test('an already cancelled booking retains every paise above the safe integer limit and cannot be cancelled again', async () => {
  // 10,000,001 tickets at 1,000,000,001 paise each.
  const booking = {
    ...reservation,
    tickets: 10000001,
    totalPriceMinor: '10000001010000001',
    status: 'cancelled',
    cancelledAt: '2026-12-12T12:00:00.000Z',
  };
  await enterProgramme({
    events: () => [
      { ...concert, capacity: 10000001, availableSeats: 10000001 },
    ],
    history: () => Response.json({ bookings: [booking] }),
  });
  openArchive();
  expect(await screen.findByText(/^cancelled$/i)).toBeTruthy();
  expect(screen.getByText(/₹10,00,00,01,01,00,000\.01/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^cancel\b/i })).toBeNull();
});
