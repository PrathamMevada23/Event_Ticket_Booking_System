import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import {
  afterAll,
  aroundEach,
  beforeAll,
  describe,
  expect,
  test,
} from 'vitest';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const client = new Client(getIntegrationDatabaseConfig());

beforeAll(() => client.connect());
afterAll(() => client.end());

aroundEach(async (runTest) => {
  await client.query('BEGIN');
  try {
    // Check deferred constraints before rollback discards their pending work.
    await client.query('SET CONSTRAINTS ALL IMMEDIATE');
    await runTest();
  } finally {
    await client.query('ROLLBACK');
  }
});

async function columnsOf(table: string, columns: string[]) {
  const result = await client.query<{
    name: string;
    type: string;
    required: boolean;
  }>(
    `SELECT attname AS name, atttypid::regtype::text AS type, attnotnull AS required
     FROM pg_catalog.pg_attribute
     WHERE attrelid = $1::regclass AND attname::text = ANY ($2::text[])
       AND NOT attisdropped`,
    [table, columns],
  );

  return Object.fromEntries(
    result.rows.map(({ name, ...definition }) => [name, definition]),
  );
}

test.each(['events', 'bookings'])(
  '%s has a UUID primary key on id',
  async (table) => {
    const result = await client.query<{ name: string; type: string }>(
      `SELECT key_column.attname AS name, key_column.atttypid::regtype::text AS type
     FROM pg_catalog.pg_constraint AS primary_key
     JOIN pg_catalog.pg_attribute AS key_column
       ON key_column.attrelid = primary_key.conrelid
       AND key_column.attnum = ANY (primary_key.conkey)
     WHERE primary_key.conrelid = $1::regclass AND primary_key.contype = 'p'`,
      [table],
    );

    expect(result.rows).toEqual([{ name: 'id', type: 'uuid' }]);
  },
);

type EventInput = {
  code: string;
  priceMinor: number;
  capacity: number;
  availableSeats: number;
};

async function insertEvent(overrides: Partial<EventInput> = {}) {
  const id = randomUUID();
  const event: EventInput = {
    code: `EVT-${id.slice(0, 8).toUpperCase()}`,
    priceMinor: 100,
    capacity: 10,
    availableSeats: 10,
    ...overrides,
  };
  await client.query(
    `INSERT INTO events (
       id, event_code, name, venue, category, starts_at,
       ticket_price_minor, capacity, available_seats
     ) VALUES (
       $1, $2, 'Test concert', 'Test venue', 'concert',
       statement_timestamp() + INTERVAL '1 day', $3, $4, $5
     )`,
    [id, event.code, event.priceMinor, event.capacity, event.availableSeats],
  );
  return { id, code: event.code };
}

describe('events', () => {
  test('requires the event code, name, venue, category, and timezone-aware start', async () => {
    const columns = await columnsOf('events', [
      'event_code',
      'name',
      'venue',
      'category',
      'starts_at',
    ]);

    expect(columns).toEqual({
      event_code: expect.objectContaining({ required: true }),
      name: expect.objectContaining({ required: true }),
      venue: expect.objectContaining({ required: true }),
      category: expect.objectContaining({ required: true }),
      starts_at: { type: 'timestamp with time zone', required: true },
    });
  });

  test('requires integer price, capacity, and available seats', async () => {
    const columns = await columnsOf('events', [
      'ticket_price_minor',
      'capacity',
      'available_seats',
    ]);

    expect(columns).toEqual({
      ticket_price_minor: { type: 'integer', required: true },
      capacity: { type: 'integer', required: true },
      available_seats: { type: 'integer', required: true },
    });
  });

  test('rejects a duplicate event code', async () => {
    const { code } = await insertEvent();

    await expect(insertEvent({ code })).rejects.toMatchObject({
      code: '23505',
    });
  });

  test('allows a free event with zero seats available', async () => {
    const { id } = await insertEvent({ priceMinor: 0, availableSeats: 0 });
    const result = await client.query(
      'SELECT ticket_price_minor, available_seats FROM events WHERE id = $1',
      [id],
    );

    expect(result.rows).toEqual([
      { ticket_price_minor: 0, available_seats: 0 },
    ]);
  });

  test.each<{ reason: string; event: Partial<EventInput> }>([
    { reason: 'a negative ticket price', event: { priceMinor: -1 } },
    { reason: 'negative capacity', event: { capacity: -1, availableSeats: 0 } },
    { reason: 'negative available seats', event: { availableSeats: -1 } },
    {
      reason: 'available seats above capacity',
      event: { capacity: 5, availableSeats: 6 },
    },
  ])('rejects $reason', async ({ event }) => {
    await expect(insertEvent(event)).rejects.toMatchObject({ code: '23514' });
  });
});

async function insertBookingParents(priceMinor = 100) {
  // Report a missing bookings table before writing user and event fixtures.
  await client.query('SELECT 1 FROM bookings LIMIT 0');

  const event = await insertEvent({ priceMinor });
  const userId = randomUUID();
  await client.query(
    'INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)',
    [userId, `booking-${userId}@example.test`, 'password-hash-fixture'],
  );
  return { userId, eventId: event.id };
}

type BookingInput = {
  userId: string;
  eventId: string;
  tickets?: number;
  totalPriceMinor?: string;
};

async function insertBooking({
  userId,
  eventId,
  tickets = 1,
  totalPriceMinor = '100',
}: BookingInput) {
  const id = randomUUID();
  await client.query(
    `INSERT INTO bookings (id, user_id, event_id, tickets, total_price_minor)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, userId, eventId, tickets, totalPriceMinor],
  );
  return id;
}

describe('bookings', () => {
  test('requires UUID references, integer tickets, a BIGINT total, status and booked_at', async () => {
    const columns = await columnsOf('bookings', [
      'user_id',
      'event_id',
      'tickets',
      'total_price_minor',
      'status',
      'booked_at',
      'cancelled_at',
    ]);

    expect(columns).toEqual({
      user_id: { type: 'uuid', required: true },
      event_id: { type: 'uuid', required: true },
      tickets: { type: 'integer', required: true },
      total_price_minor: { type: 'bigint', required: true },
      status: expect.objectContaining({ required: true }),
      booked_at: { type: 'timestamp with time zone', required: true },
      cancelled_at: { type: 'timestamp with time zone', required: false },
    });
  });

  test('rejects a booking for a missing user', async () => {
    const parents = await insertBookingParents();

    await expect(
      insertBooking({ ...parents, userId: randomUUID() }),
    ).rejects.toMatchObject({ code: '23503' });
  });

  test('rejects a booking for a missing event', async () => {
    const parents = await insertBookingParents();

    await expect(
      insertBooking({ ...parents, eventId: randomUUID() }),
    ).rejects.toMatchObject({ code: '23503' });
  });

  test('restricts deleting a user with a booking', async () => {
    const parents = await insertBookingParents();
    await insertBooking(parents);

    await expect(
      client.query('DELETE FROM users WHERE id = $1', [parents.userId]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  test('restricts deleting an event with a booking', async () => {
    const parents = await insertBookingParents();
    await insertBooking(parents);

    await expect(
      client.query('DELETE FROM events WHERE id = $1', [parents.eventId]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  test.each([0, -1])('rejects a booking for %i tickets', async (tickets) => {
    const parents = await insertBookingParents();

    await expect(insertBooking({ ...parents, tickets })).rejects.toMatchObject({
      code: '23514',
    });
  });

  test('rejects a negative total price', async () => {
    const parents = await insertBookingParents();

    await expect(
      insertBooking({ ...parents, totalPriceMinor: '-1' }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  test.each([
    { priceMinor: 0, tickets: 1, totalPriceMinor: '0' },
    { priceMinor: 1_500_000_000, tickets: 2, totalPriceMinor: '3000000000' },
  ])('stores a total of $totalPriceMinor paise', async (booking) => {
    const parents = await insertBookingParents(booking.priceMinor);
    const id = await insertBooking({ ...parents, ...booking });
    const result = await client.query(
      'SELECT total_price_minor::text AS total FROM bookings WHERE id = $1',
      [id],
    );

    expect(result.rows).toEqual([{ total: booking.totalPriceMinor }]);
  });

  test('defaults to confirmed and leaves cancelled_at null', async () => {
    const id = await insertBooking(await insertBookingParents());
    const result = await client.query(
      'SELECT status, cancelled_at FROM bookings WHERE id = $1',
      [id],
    );

    expect(result.rows).toEqual([{ status: 'confirmed', cancelled_at: null }]);
  });

  test('accepts the cancelled status', async () => {
    const id = await insertBooking(await insertBookingParents());
    const result = await client.query(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = clock_timestamp()
       WHERE id = $1 RETURNING status`,
      [id],
    );

    expect(result.rows).toEqual([{ status: 'cancelled' }]);
  });

  test('rejects a status outside confirmed and cancelled', async () => {
    const id = await insertBooking(await insertBookingParents());

    await expect(
      client.query('UPDATE bookings SET status = $1 WHERE id = $2', [
        'pending',
        id,
      ]),
    ).rejects.toMatchObject({ code: expect.stringMatching(/^(23514|22P02)$/) });
  });

  test('sets booked_at from the database clock when omitted', async () => {
    const id = await insertBooking(await insertBookingParents());
    const result = await client.query(
      `SELECT booked_at BETWEEN transaction_timestamp() - INTERVAL '1 second'
         AND clock_timestamp() + INTERVAL '1 second' AS is_current
       FROM bookings WHERE id = $1`,
      [id],
    );

    expect(result.rows).toEqual([{ is_current: true }]);
  });
});
