import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { App } from '../../src/App';

export const concert = {
  id: crypto.randomUUID(),
  eventCode: 'EV-042',
  name: 'Riverside Quartet',
  category: 'Music',
  venue: 'Riverfront Hall',
  startsAt: '2099-02-14T14:00:00.000Z',
  ticketPriceMinor: 125050,
  capacity: 50,
  availableSeats: 3,
};
export const reservation = {
  id: crypto.randomUUID(),
  eventId: concert.id,
  tickets: 2,
  totalPriceMinor: '150025',
  status: 'confirmed',
  bookedAt: '2026-12-12T10:00:00.000Z',
  cancelledAt: null,
};
export const bookPath = '/api/events/' + concert.id + '/book';
export const cancelPath = '/api/bookings/' + reservation.id + '/cancel';

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

type Handler = (request: Request, url: URL) => Response | Promise<Response>;
type Scenario = {
  events?: () => (typeof concert)[];
  search?: Handler;
  history?: Handler;
  book?: Handler;
  cancel?: Handler;
};

export function button(name: RegExp) {
  return screen.getByRole<HTMLButtonElement>('button', { name });
}

export async function enterProgramme(routes: Scenario = {}) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    sub: crypto.randomUUID(),
    role: 'customer',
    iat: now,
    exp: now + 3600,
    iss: 'event-booking-api',
    aud: 'event-booking-client',
  };
  const token = 'header.' + btoa(JSON.stringify(claims)) + '.test';
  vi.stubGlobal(
    'fetch',
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(
        typeof input === 'string' ? new URL(input, location.href) : input,
        init,
      );
      const url = new URL(req.url);
      if (url.origin !== location.origin) throw new Error('Unexpected origin');
      const route = req.method + ' ' + url.pathname;
      if (route === 'POST /api/auth/login') return Response.json({ token });
      if (req.headers.get('Authorization') !== 'Bearer ' + token)
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      if (route === 'GET /api/events')
        return Response.json({ events: routes.events?.() ?? [concert] });
      const handlers: Record<string, Handler | undefined> = {
        'GET /api/events/search': routes.search,
        'GET /api/bookings/me':
          routes.history ?? (() => Response.json({ bookings: [] })),
        ['POST ' + bookPath]: routes.book,
        ['POST ' + cancelPath]: routes.cancel,
      };
      return (
        handlers[route]?.(req, url) ??
        Response.json({ error: 'Unexpected request' }, { status: 404 })
      );
    },
  );
  render(<App />);
  fireEvent.change(screen.getByLabelText(/email/i), {
    target: { value: 'reader@example.test' },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: crypto.randomUUID() },
  });
  fireEvent.click(button(/sign in/i));
  await screen.findByRole('heading', { name: concert.name });
}

export function openArchive() {
  fireEvent.click(screen.getByRole('link', { name: /my bookings/i }));
}
