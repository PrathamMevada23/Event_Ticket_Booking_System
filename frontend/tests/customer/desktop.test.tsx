import { fireEvent, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import {
  button,
  concert,
  enterProgramme,
  openArchive,
  reservation,
} from './fixture';

const cancelled = {
  ...reservation,
  id: crypto.randomUUID(),
  tickets: 1,
  totalPriceMinor: '75025',
  status: 'cancelled',
  cancelledAt: '2026-12-12T12:00:00.000Z',
};
function filter(name: RegExp) {
  return screen.getByRole('radio', { name });
}
async function showArchive() {
  await enterProgramme({
    history: () => Response.json({ bookings: [reservation, cancelled] }),
  });
  openArchive();
  await screen.findByText(/₹1,500\.25/);
}

test('filtering the stacked archive leaves only matching tickets and updates the visible actions', async () => {
  await showArchive();
  fireEvent.click(filter(/^cancelled\s+1$/i));
  expect(screen.queryByText(/₹1,500\.25/)).toBeNull();
  expect(screen.getByText(/₹750\.25/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /cancel booking/i })).toBeNull();
  fireEvent.click(filter(/^confirmed\s+1$/i));
  expect(screen.queryByText(/₹750\.25/)).toBeNull();
  expect(button(/cancel booking/i)).toBeTruthy();
  fireEvent.click(filter(/^all\s+2$/i));
  expect(screen.getAllByRole('article')).toHaveLength(2);
});

test('desktop selection distinguishes two bookings for the same event and follows the active filter', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  await enterProgramme({
    history: () => Response.json({ bookings: [reservation, cancelled] }),
  });
  openArchive();
  const list = within(
    await screen.findByRole('list', { name: /ticket archive/i }),
  );
  const rows = list.getAllByRole('button');
  expect(rows).toHaveLength(2);
  expect(rows[0].getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(rows[1]);
  const preview = within(screen.getByRole('article'));
  expect(preview.getByText(/₹750\.25/)).toBeTruthy();
  expect(preview.queryByRole('button', { name: /cancel booking/i })).toBeNull();
  fireEvent.click(button(/booking details/i));
  expect(preview.getByText(cancelled.id)).toBeTruthy();
  fireEvent.click(filter(/^confirmed\s+1$/i));
  expect(
    within(screen.getByRole('article')).getByText(/₹1,500\.25/),
  ).toBeTruthy();
  expect(button(/cancel booking/i)).toBeTruthy();
});

test('an empty status filter can return to the full archive', async () => {
  await enterProgramme({
    history: () => Response.json({ bookings: [reservation] }),
  });
  openArchive();
  fireEvent.click(
    await screen.findByRole('radio', { name: /^cancelled\s+0$/i }),
  );
  expect(screen.getByText(/no cancelled bookings/i)).toBeTruthy();
  expect(screen.queryByRole('article')).toBeNull();
  fireEvent.click(filter(/^all\s+1$/i));
  expect(screen.getByRole('article')).toBeTruthy();
});

test('free admission is labelled in discovery and retains an exact zero reservation total', async () => {
  await enterProgramme({ events: () => [{ ...concert, ticketPriceMinor: 0 }] });
  expect(screen.getByText(/^free$/i)).toBeTruthy();
  fireEvent.click(button(/^book\b/i));
  expect(within(screen.getByRole('dialog')).getByText(/^₹0$/)).toBeTruthy();
});
