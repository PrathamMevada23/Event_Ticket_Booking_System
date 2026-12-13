import { App } from '../src/App';
import { anonymous, browserApi } from './browser-session';
import {
  revalidationInterval,
  useRevalidation,
} from '../src/lib/useRevalidation';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { test, expect, vi } from 'vitest';
import {
  enterProgramme,
  concert,
  openArchive,
  reservation,
  button,
} from './customer/fixture';
import { enter, jazz, ledgerRow, open } from './admin/fixture';

test('focus and reconnect refresh inventory without replacing the reservation or changing quantity', async () => {
  let availableSeats = 3;
  await enterProgramme({ events: () => [{ ...concert, availableSeats }] });
  fireEvent.click(button(/book/i));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: /increase/i }));
  availableSeats = 2;
  fireEvent(window, new Event('focus'));
  await screen.findByText(/2 of 50/i);
  expect(screen.getByRole('dialog')).toBe(dialog);
  expect(
    within(dialog).getByRole<HTMLInputElement>('textbox', {
      name: /ticket quantity/i,
    }).value,
  ).toBe('2');
  availableSeats = 1;
  fireEvent(window, new Event('online'));
  await screen.findByText(/1 of 50/i);
});

test('the authenticated wordmark navigates to Events through the existing session', async () => {
  await enterProgramme();
  openArchive();
  await screen.findByRole('heading', { name: /my bookings/i });
  fireEvent.click(screen.getByRole('link', { name: /^counterfoil/i }));
  await screen.findByRole('heading', { name: /upcoming events/i });
  expect(location.pathname).toBe('/events');
});

test('bookings revalidate without leaving the archive', async () => {
  let status = 'confirmed';
  await enterProgramme({
    history: () =>
      Response.json({
        bookings: [
          {
            ...reservation,
            status,
            cancelledAt: status === 'cancelled' ? '2026-12-13T10:00:00Z' : null,
          },
        ],
      }),
  });
  openArchive();
  await screen.findByText(/^confirmed$/i);
  status = 'cancelled';
  fireEvent(window, new Event('focus'));
  await screen.findByText(/^cancelled$/i);
});

test('ledger refresh updates inventory while keeping an unsaved event draft', async () => {
  let availableSeats = jazz.availableSeats;
  await enter({
    read: () => Response.json({ events: [{ ...jazz, availableSeats }] }),
  });
  const dialog = await open(/edit event/i);
  const name = dialog.getByRole<HTMLInputElement>('textbox', {
    name: /event name/i,
  });
  fireEvent.change(name, { target: { value: 'My unsaved title' } });
  availableSeats -= 1;
  fireEvent(window, new Event('focus'));
  await waitFor(() =>
    expect(ledgerRow().textContent).toMatch(/available\s*41/i),
  );
  expect(name.value).toBe('My unsaved title');
});

test('the anonymous wordmark links from registration back to Login', async () => {
  browserApi(anonymous);
  history.replaceState(null, '', '/register');
  render(<App />);
  await screen.findByRole('button', { name: /create account/i });
  const logo = screen.getByRole('link', { name: /^counterfoil/i });
  expect(logo.getAttribute('href')).toBe('/login');
  fireEvent.click(logo);
  await screen.findByRole('button', { name: /sign in/i });
  expect(location.pathname).toBe('/login');
});

test('polling waits for a read to settle, pauses in hidden tabs and backs off on failure', async () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  let settle!: () => void;
  const pending = new Promise<void>((resolve) => {
    settle = resolve;
  });
  const read = vi
    .fn<(_: AbortSignal) => Promise<void>>()
    .mockImplementationOnce(() => pending)
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue(undefined);
  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const { unmount } = renderHook(() => useRevalidation(read));
  try {
    expect(read).toHaveBeenCalledTimes(1);
    fireEvent(window, new Event('focus'));
    await advance(revalidationInterval * 2);
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => settle());
    await advance(revalidationInterval);
    expect(read).toHaveBeenCalledTimes(2);
    fireEvent(window, new Event('focus'));
    await advance(revalidationInterval);
    expect(read).toHaveBeenCalledTimes(2);
    visibility.mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    await advance(revalidationInterval * 3);
    expect(read).toHaveBeenCalledTimes(2);
    visibility.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    await advance(0);
    expect(read).toHaveBeenCalledTimes(3);
  } finally {
    unmount();
    visibility.mockRestore();
    vi.useRealTimers();
  }
});

test('explicit revalidation invalidates the in-flight read and starts a fresh one once settled', async () => {
  let settle!: (value: string) => void;
  const old = new Promise<string>((resolve) => {
    settle = resolve;
  });
  const read = vi
    .fn<(_: AbortSignal) => Promise<string>>()
    .mockImplementationOnce(() => old)
    .mockResolvedValue('new snapshot');
  const { result } = renderHook(() => useRevalidation(read));
  const refresh = result.current();
  expect(result.current()).toBe(refresh);
  expect(read.mock.calls[0][0].aborted).toBe(true);
  expect(read).toHaveBeenCalledTimes(1);
  settle('old snapshot');
  await expect(refresh).resolves.toBe('new snapshot');
  expect(read).toHaveBeenCalledTimes(2);
});

test('a price conflict at submit preserves quantity and requires a second confirmation', async () => {
  let ticketPriceMinor = concert.ticketPriceMinor;
  const sentPrices: (string | null)[] = [];
  await enterProgramme({
    events: () => [{ ...concert, ticketPriceMinor }],
    book: (request) => {
      sentPrices.push(request.headers.get('X-Counterfoil-Price'));
      if (sentPrices.length === 1) {
        ticketPriceMinor = 140000;
        return Response.json(
          { error: 'The ticket price changed' },
          { status: 409 },
        );
      }
      return Response.json(
        { booking: { ...reservation, totalPriceMinor: '280000' } },
        { status: 201 },
      );
    },
  });
  fireEvent.click(button(/book/i));
  const dialog = within(await screen.findByRole('dialog'));
  fireEvent.click(dialog.getByRole('button', { name: /increase/i }));
  fireEvent.click(dialog.getByRole('button', { name: /confirm booking/i }));
  await dialog.findByText(/price changed from/i);
  expect(
    dialog.getByRole<HTMLInputElement>('textbox', { name: /ticket quantity/i })
      .value,
  ).toBe('2');
  expect(screen.queryByRole('dialog', { name: /issued ticket/i })).toBeNull();
  expect(sentPrices).toEqual(['125050']);
  fireEvent.click(dialog.getByRole('button', { name: /confirm booking/i }));
  await screen.findByRole('dialog', { name: /issued ticket/i });
  expect(sentPrices).toEqual(['125050', '140000']);
});
