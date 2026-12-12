import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from '../../src/App';
import { browserApi, identity, sessionPath } from '../browser-session';
import {
  concert,
  reservation,
  bookPath,
  cancelPath,
} from '../customer/fixture';
import { enter, open, create, change } from './fixture';

test('new events default to a future IST minute and prevent past start times', async () => {
  await enter();
  const form = await open(create);
  const input = form.getByLabelText<HTMLInputElement>(/start.*IST/i);
  expect(input.type).toBe('datetime-local');
  expect(Date.parse(input.min + '+05:30')).toBeGreaterThan(Date.now());
  expect(Date.parse(input.value + '+05:30')).toBeGreaterThanOrEqual(
    Date.parse(input.min + '+05:30'),
  );
  change(input, '2001-01-01T00:00');
  expect(input.validity.rangeUnderflow).toBe(true);
  fireEvent.click(form.getByRole('button', { name: /create event/i }));
  expect(form.getByText(/future.*IST/i)).toBeTruthy();
});

test('restored administrators can search Events, book and cancel their own booking through the shared programme', async () => {
  const session = identity('admin');
  let booking: import('../../src/lib/api').Booking = {
    ...reservation,
    status: 'confirmed',
  };
  const calls = browserApi((path) => {
    if (path === sessionPath) return Response.json(session);
    if (path === '/api/events' || path === '/api/events/search')
      return Response.json({ events: [concert] });
    if (path === bookPath) return Response.json({ booking }, { status: 201 });
    if (path === cancelPath) {
      booking = {
        ...reservation,
        status: 'cancelled',
        cancelledAt: new Date().toISOString(),
      };
      return Response.json({ booking });
    }
    return Response.json({ bookings: [booking] });
  });
  history.replaceState(null, '', '/admin');
  render(<App />);
  fireEvent.click(await screen.findByRole('link', { name: 'Events' }));
  change(screen.getByLabelText('Event name'), 'Quartet');
  await screen.findByText(/searching/i);
  const book = await screen.findByRole<HTMLButtonElement>('button', {
    name: /^book tickets/i,
  });
  await waitFor(() => expect(book.disabled).toBe(false));
  expect(
    calls.some((r) => r.url.endsWith('/api/events/search?name=Quartet')),
  ).toBe(true);
  fireEvent.click(book);
  const click = async (name: RegExp) =>
    fireEvent.click(await screen.findByRole('button', { name }));
  await click(/increase/i);
  await click(/confirm booking/i);
  await click(/my bookings/i);
  await click(/cancel booking/i);
  await click(/confirm cancellation/i);
  await screen.findByText(/^cancelled$/i);
  expect(
    calls
      .filter((r) => r.method === 'POST')
      .map((r) => new URL(r.url).pathname),
  ).toEqual([bookPath, cancelPath]);
  expect(screen.getByRole('link', { name: /box office/i })).toBeTruthy();
});
