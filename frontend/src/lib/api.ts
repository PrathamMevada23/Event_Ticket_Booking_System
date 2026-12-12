export class ApiError extends Error {
  constructor(readonly status: number) {
    super('Request failed');
  }
}

async function request(
  path: '/auth/login' | '/auth/register' | '/events',
  options: RequestInit,
): Promise<unknown> {
  const response = await fetch('/api' + path, {
    ...options,
    mode: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.any([
      AbortSignal.timeout(15000),
      ...(options.signal ? [options.signal] : []),
    ]),
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.json();
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type Session = {
  token: string;
  expires: number;
  role: 'admin' | 'customer';
};

export async function authenticate(
  register: boolean,
  email: string,
  password: string,
): Promise<Session | null> {
  const data = await request(register ? '/auth/register' : '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!object(data)) throw new Error('Invalid response');
  if (register) {
    if (
      !object(data.user) ||
      data.user.role !== 'customer' ||
      typeof data.user.id !== 'string' ||
      typeof data.user.email !== 'string'
    )
      throw new Error('Invalid user');
    return null;
  }
  const token = data.token;
  if (typeof token !== 'string' || token.split('.').length !== 3)
    throw new Error('Invalid session');
  // Claims drive display and expiry only. Express verifies every protected request.
  const claims: unknown = JSON.parse(
    atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')),
  );
  if (
    !object(claims) ||
    (claims.role !== 'customer' && claims.role !== 'admin') ||
    typeof claims.exp !== 'number' ||
    claims.exp * 1000 <= Date.now()
  )
    throw new Error('Invalid claims');
  return { token, role: claims.role, expires: claims.exp * 1000 };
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
    value <= 2147483647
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
  token: string,
  signal: AbortSignal,
): Promise<ProgrammeEvent[]> {
  const data = await request('/events', {
    signal,
    headers: { Authorization: 'Bearer ' + token },
  });
  if (
    !object(data) ||
    !Array.isArray(data.events) ||
    !data.events.every(validEvent)
  )
    throw new Error('Invalid programme');
  return data.events;
}
