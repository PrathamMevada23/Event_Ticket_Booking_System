export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason?: string,
    readonly retryAfter?: number,
  ) {
    super('Request failed');
  }
}

async function request(
  path:
    | '/auth/session'
    | '/auth/logout'
    | '/auth/login'
    | '/auth/register'
    | '/events'
    | `/events/search?${string}`
    | '/bookings/me'
    | `/events/${string}`
    | `/bookings/${string}/cancel`,
  options: RequestInit,
): Promise<unknown> {
  const response = await fetch('/api' + path, {
    ...options,
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.any([
      AbortSignal.timeout(15000),
      ...(options.signal ? [options.signal] : []),
    ]),
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const delay = Number(response.headers.get('Retry-After'));
    throw new ApiError(
      response.status,
      object(body) && typeof body.error === 'string' ? body.error : undefined,
      Number.isSafeInteger(delay) && delay > 0 ? delay : undefined,
    );
  }
  if (
    options.method === 'DELETE' ||
    path === '/auth/login' ||
    path === '/auth/logout'
  ) {
    if (response.status !== 204)
      throw new Error('Expected an empty success response');
    return null;
  }
  return response.json();
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type Session = {
  userId: string;
  expires: number;
  role: 'admin' | 'customer';
};

export async function restore(signal?: AbortSignal): Promise<Session | null> {
  const data = await request('/auth/session', { signal });
  if (
    !object(data) ||
    !object(data.user) ||
    typeof data.user.id !== 'string' ||
    !data.user.id.trim() ||
    (data.user.role !== 'admin' && data.user.role !== 'customer') ||
    !timestamp(data.expiresAt)
  )
    return null;
  const expires = Date.parse(data.expiresAt);
  if (expires <= Date.now()) return null;
  return { userId: data.user.id, role: data.user.role, expires };
}

const browser = { 'X-Counterfoil': 'browser' };
export async function logout() {
  await request('/auth/logout', { method: 'POST', headers: browser });
}

export async function authenticate(
  register: boolean,
  email: string,
  password: string,
): Promise<Session | null> {
  const options = {
    method: 'POST',
    headers: { ...browser, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  };
  let registeredId: string | undefined;
  if (register) {
    const data = await request('/auth/register', options);
    if (
      !object(data) ||
      !object(data.user) ||
      data.user.role !== 'customer' ||
      typeof data.user.email !== 'string' ||
      typeof data.user.id !== 'string' ||
      !data.user.id
    )
      throw new Error('Invalid registration response');
    registeredId = data.user.id;
  }
  try {
    await request('/auth/login', options);
  } catch (error) {
    if (registeredId) return null;
    throw error;
  }
  try {
    const session = await restore();
    if (
      !session ||
      (registeredId &&
        (session.userId !== registeredId || session.role !== 'customer'))
    )
      throw new Error('Could not confirm session');
    return session;
  } catch (error) {
    // Do not offer to repeat a registration the server has already confirmed.
    if (registeredId) return null;
    throw new Error('Could not confirm session', { cause: error });
  }
}

export type ProgrammeEvent = {
  id: string;
  eventCode: string;
  name: string;
  category: string;
  venue: string;
  startsAt: string;
  capacity: number;
  availableSeats: number;
  ticketPriceMinor: number;
};

function count(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= maximum
  );
}

function validEvent(value: unknown): value is ProgrammeEvent {
  return (
    object(value) &&
    [value.id, value.name, value.category, value.venue, value.eventCode].every(
      (field) => typeof field === 'string' && field.trim(),
    ) &&
    typeof value.startsAt === 'string' &&
    value.startsAt.endsWith('Z') &&
    Number.isFinite(Date.parse(value.startsAt)) &&
    count(value.ticketPriceMinor) &&
    count(value.capacity) &&
    count(value.availableSeats) &&
    value.availableSeats <= value.capacity
  );
}

export async function getEvents(
  userId: string,
  signal: AbortSignal,
  query = '',
): Promise<ProgrammeEvent[]> {
  const data = await request(query ? `/events/search?${query}` : '/events', {
    signal,
    headers: { 'X-Counterfoil': userId },
  });
  if (
    !object(data) ||
    !Array.isArray(data.events) ||
    !data.events.every(validEvent)
  )
    throw new Error('Invalid programme');
  return data.events;
}

export type Booking = {
  id: string;
  eventId: string;
  tickets: number;
  totalPriceMinor: string;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
  cancelledAt: string | null;
};

function timestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.endsWith('Z') &&
    Number.isFinite(Date.parse(value))
  );
}
function validBooking(value: unknown): value is Booking {
  return (
    object(value) &&
    typeof value.id === 'string' &&
    typeof value.eventId === 'string' &&
    count(value.tickets) &&
    value.tickets > 0 &&
    typeof value.totalPriceMinor === 'string' &&
    /^\d{1,19}$/.test(value.totalPriceMinor) &&
    timestamp(value.bookedAt) &&
    ((value.status === 'confirmed' && value.cancelledAt === null) ||
      (value.status === 'cancelled' && timestamp(value.cancelledAt)))
  );
}

export async function getBookings(
  userId: string,
  signal: AbortSignal,
): Promise<Booking[]> {
  const data = await request('/bookings/me', {
    signal,
    headers: { 'X-Counterfoil': userId },
  });
  if (
    !object(data) ||
    !Array.isArray(data.bookings) ||
    !data.bookings.every(validBooking)
  )
    throw new Error('Invalid history');
  return data.bookings;
}

export type Operation =
  | { eventId: string; tickets: number; reviewedPrice: number }
  | { bookingId: string };
export async function changeBooking(
  userId: string,
  signal: AbortSignal,
  operation: Operation,
) {
  const book = 'eventId' in operation;
  const data = await request(
    book
      ? `/events/${encodeURIComponent(operation.eventId)}/book`
      : `/bookings/${encodeURIComponent(operation.bookingId)}/cancel`,
    {
      signal,
      method: 'POST',
      headers: {
        'X-Counterfoil': userId,
        ...(book
          ? {
              'Content-Type': 'application/json',
              'X-Counterfoil-Price': String(operation.reviewedPrice),
            }
          : {}),
      },
      body: book ? JSON.stringify({ tickets: operation.tickets }) : undefined,
    },
  );
  if (!object(data) || !validBooking(data.booking))
    throw new Error('Invalid booking');
  const result = data.booking;
  if (
    book
      ? result.status !== 'confirmed' ||
        result.eventId !== operation.eventId ||
        result.tickets !== operation.tickets
      : result.status !== 'cancelled' || result.id !== operation.bookingId
  )
    throw new Error('Unexpected booking');
  return result;
}

export const maximum = 2_147_483_647;
export type EventDetails = Omit<
  ProgrammeEvent,
  'id' | 'capacity' | 'availableSeats'
>;
export type EventMutation =
  | { kind: 'create'; data: EventDetails & { capacity: number } }
  | { kind: 'edit'; id: string; data: Partial<EventDetails> }
  | { kind: 'add'; id: string; data: { seats: number } }
  | { kind: 'delete'; id: string };

export async function changeEvent(
  userId: string,
  operation: EventMutation,
  signal: AbortSignal,
) {
  const { kind } = operation;
  const path =
    kind === 'create'
      ? ('/events' as const)
      : (`/events/${encodeURIComponent(operation.id)}${kind === 'add' ? '/add-seats' : ''}` as const);
  const data = await request(path, {
    method: kind === 'delete' ? 'DELETE' : kind === 'edit' ? 'PUT' : 'POST',
    signal,
    headers: {
      'X-Counterfoil': userId,
      ...(kind === 'delete' ? {} : { 'Content-Type': 'application/json' }),
    },
    body: kind === 'delete' ? undefined : JSON.stringify(operation.data),
  });
  if (kind === 'delete') return null;
  if (!object(data) || !validEvent(data.event))
    throw new Error('Invalid event');
  const result = data.event;
  if (
    kind === 'create'
      ? result.eventCode !== operation.data.eventCode.trim().toUpperCase()
      : result.id !== operation.id
  )
    throw new Error('Unexpected event');
  return result;
}
