import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import request, { type Response, type Test } from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { withTransaction } from '../../src/database/transaction.js';
import { signAccessToken } from '../../src/features/auth/auth-token.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const config = getIntegrationDatabaseConfig();
const fixtures = createDatabasePool(config);
const firstPool = createDatabasePool({ ...config, max: 1 });
const secondPool = createDatabasePool({ ...config, max: 1 });
const jwtSecret = randomBytes(32).toString('base64url');
const firstApi = request(createApp({ pool: firstPool, jwtSecret }));
const secondApi = request(createApp({ pool: secondPool, jwtSecret }));

type Account = { id: string; token: string };
let owner: Account;
let other: Account;
let admin: Account;
let firstPid: number;
let secondPid: number;

async function seedAccount(role: 'customer' | 'admin'): Promise<Account> {
  const {
    rows: [user],
  } = await fixtures.query<{ id: string }>(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    [`booking-${randomUUID()}@example.test`, 'fixture-hash', role],
  );
  return {
    id: user.id,
    token: await signAccessToken({ id: user.id, role }, jwtSecret),
  };
}

beforeAll(async () => {
  [owner, other, admin] = await Promise.all([
    seedAccount('customer'),
    seedAccount('customer'),
    seedAccount('admin'),
  ]);
  const [first, second] = await Promise.all([
    firstPool.query<{ pid: number }>('SELECT pg_backend_pid() AS pid'),
    secondPool.query<{ pid: number }>('SELECT pg_backend_pid() AS pid'),
  ]);
  firstPid = first.rows[0].pid;
  secondPid = second.rows[0].pid;
  expect(firstPid).not.toBe(secondPid);
});

afterAll(() =>
  Promise.all([fixtures.end(), firstPool.end(), secondPool.end()]),
);

function futureDate() {
  return new Date(Date.now() + 7 * 86_400_000).toISOString();
}

async function seedEvent({
  capacity = 10,
  price = 1500,
  started = false,
} = {}) {
  const {
    rows: [event],
  } = await fixtures.query<{ id: string }>(
    `INSERT INTO events (event_code, name, venue, category, starts_at,
                         ticket_price_minor, capacity, available_seats)
     VALUES ($1, 'Fixture concert', 'Main hall', 'concert',
             clock_timestamp() + $2::interval, $3, $4, $4) RETURNING id`,
    [
      `BOOK-${randomUUID()}`.toUpperCase(),
      started ? '-1 day' : '1 day',
      price,
      capacity,
    ],
  );
  return event.id;
}

async function seedBooking(
  eventId: string,
  user: Account,
  tickets: number,
  status: 'confirmed' | 'cancelled' = 'confirmed',
) {
  return withTransaction(fixtures, async (client) => {
    const {
      rows: [event],
    } = await client.query<{ ticket_price_minor: number }>(
      'SELECT ticket_price_minor FROM events WHERE id = $1 FOR UPDATE',
      [eventId],
    );
    const {
      rows: [booking],
    } = await client.query<{ id: string }>(
      `INSERT INTO bookings (event_id, user_id, tickets, total_price_minor, status, cancelled_at)
       VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 = 'cancelled' THEN CURRENT_TIMESTAMP END)
       RETURNING id`,
      [
        eventId,
        user.id,
        tickets,
        (BigInt(event.ticket_price_minor) * BigInt(tickets)).toString(),
        status,
      ],
    );
    if (status === 'confirmed') {
      await client.query(
        'UPDATE events SET available_seats = available_seats - $2 WHERE id = $1',
        [eventId, tickets],
      );
    }
    return booking.id;
  });
}

async function eventBookings(eventId: string) {
  const { rows } = await fixtures.query<{
    id: string;
    user_id: string;
    tickets: number;
    total_price_minor: string;
    status: 'confirmed' | 'cancelled';
    booked_at: Date;
    cancelled_at: Date | null;
  }>(
    `SELECT id, user_id, tickets, total_price_minor, status, booked_at, cancelled_at
     FROM bookings WHERE event_id = $1 ORDER BY id`,
    [eventId],
  );
  return rows;
}

async function expectInventory(
  eventId: string,
  capacity: number,
  available: number,
) {
  const { rows } = await fixtures.query(
    `SELECT capacity, available_seats,
            capacity = available_seats + COALESCE(
              (SELECT SUM(tickets) FROM bookings WHERE event_id = events.id AND status = 'confirmed'), 0
            ) AS balanced
     FROM events WHERE id = $1`,
    [eventId],
  );
  expect(rows).toEqual([
    { capacity, available_seats: available, balanced: true },
  ]);
}

function book(id: string, tickets: number, user = owner, api = firstApi) {
  return api
    .post(`/api/events/${id}/book`)
    .set('Authorization', `Bearer ${user.token}`)
    .send({ tickets });
}

function cancel(id: string, user = owner, api = firstApi) {
  return api
    .post(`/api/bookings/${id}/cancel`)
    .set('Authorization', `Bearer ${user.token}`);
}

function expectJsonError(response: Response) {
  expect(response.headers['content-type']).toMatch(/application\/json/);
  expect(response.body).toMatchObject({ error: expect.stringMatching(/\S/) });
}

test.each([
  ['post', `/api/events/${randomUUID()}/book`],
  ['get', '/api/bookings/me'],
  ['post', `/api/bookings/${randomUUID()}/cancel`],
] as const)('%s %s requires authentication', async (method, path) => {
  await firstApi[method](path).expect(401);
});

describe('booking', () => {
  test('stores a confirmed booking for the caller at the event price', async () => {
    const eventId = await seedEvent({ price: 2575 });
    const response = await book(eventId, 3).expect(201);
    const bookings = await eventBookings(eventId);
    expect(bookings).toEqual([
      expect.objectContaining({
        id: expect.any(String),
        user_id: owner.id,
        status: 'confirmed',
        tickets: 3,
        total_price_minor: '7725',
        booked_at: expect.any(Date),
        cancelled_at: null,
      }),
    ]);
    expect(response.body.booking).toMatchObject({
      id: bookings[0].id,
      eventId,
      status: 'confirmed',
      tickets: 3,
      totalPriceMinor: '7725',
      bookedAt: bookings[0].booked_at.toISOString(),
    });
    await expectInventory(eventId, 10, 7);
  });

  test('calculates totals exactly above the JavaScript safe integer limit', async () => {
    const eventId = await seedEvent({
      capacity: 5_000_001,
      price: 2_147_483_647,
    });
    const totalPriceMinor = (5_000_001n * 2_147_483_647n).toString();
    const response = await book(eventId, 5_000_001).expect(201);

    expect(response.body.booking.totalPriceMinor).toBe(totalPriceMinor);
    expect(await eventBookings(eventId)).toEqual([
      expect.objectContaining({ total_price_minor: totalPriceMinor }),
    ]);
    await expectInventory(eventId, 5_000_001, 0);
  });

  test.each([
    {},
    { tickets: 0 },
    { tickets: -1 },
    { tickets: 1.5 },
    { tickets: '2' },
  ])('rejects ticket input %j without changing inventory', async (payload) => {
    const eventId = await seedEvent();
    expectJsonError(
      await firstApi
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send(payload)
        .expect(400),
    );
    expect(await eventBookings(eventId)).toEqual([]);
    await expectInventory(eventId, 10, 10);
  });

  test.each([
    { occupied: 3, tickets: 3 },
    { occupied: 5, tickets: 1 },
  ])(
    'rejects $tickets tickets when $occupied of five are booked',
    async ({ occupied, tickets }) => {
      const eventId = await seedEvent({ capacity: 5 });
      await seedBooking(eventId, other, occupied);
      const before = await eventBookings(eventId);
      expectJsonError(await book(eventId, tickets).expect(409));
      expect(await eventBookings(eventId)).toEqual(before);
      await expectInventory(eventId, 5, 5 - occupied);
    },
  );

  test('returns an API error for a nonexistent event', async () => {
    expectJsonError(await book(randomUUID(), 1).expect(404));
  });

  test('rejects an event that has already started', async () => {
    const eventId = await seedEvent({ started: true });
    expectJsonError(await book(eventId, 1).expect(409));
    expect(await eventBookings(eventId)).toEqual([]);
    await expectInventory(eventId, 10, 10);
  });

  test('rolls back inventory and the booking when commit fails', async () => {
    const eventId = await seedEvent();
    await fixtures.query(`
      CREATE FUNCTION test_reject_booking_commit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'test booking commit failure';
      END
      $$;
      CREATE CONSTRAINT TRIGGER test_reject_booking_commit
        AFTER INSERT ON bookings DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION test_reject_booking_commit();
    `);

    try {
      const response = await book(eventId, 2).expect(500);
      expectJsonError(response);
      expect(response.text).not.toContain('test booking commit failure');
      expect(await eventBookings(eventId)).toEqual([]);
      await expectInventory(eventId, 10, 10);
    } finally {
      await fixtures.query(`
        DROP TRIGGER test_reject_booking_commit ON bookings;
        DROP FUNCTION test_reject_booking_commit();
      `);
    }
  });
});

describe('cancellation', () => {
  test('cancels an owned booking before start and restores its seats', async () => {
    const eventId = await seedEvent();
    const bookingId = await seedBooking(eventId, owner, 2);
    const [before] = await eventBookings(eventId);
    const response = await cancel(bookingId).expect(200);
    const [after] = await eventBookings(eventId);
    expect(after).toEqual({
      ...before,
      status: 'cancelled',
      cancelled_at: expect.any(Date),
    });
    expect(after.cancelled_at!.getTime()).toBeGreaterThanOrEqual(
      before.booked_at.getTime(),
    );
    const {
      rows: [clock],
    } = await fixtures.query<{ now: Date }>('SELECT clock_timestamp() AS now');
    expect(after.cancelled_at!.getTime()).toBeLessThanOrEqual(
      clock.now.getTime(),
    );
    expect(response.body.booking).toMatchObject({
      id: bookingId,
      status: 'cancelled',
      cancelledAt: after.cancelled_at!.toISOString(),
    });
    await expectInventory(eventId, 10, 10);
  });

  test.each(['customer', 'admin'] as const)(
    'denies a %s who does not own the booking',
    async (role) => {
      const eventId = await seedEvent();
      const bookingId = await seedBooking(eventId, owner, 2);
      const before = await eventBookings(eventId);
      const response = await cancel(
        bookingId,
        role === 'admin' ? admin : other,
      ).expect(404);
      expectJsonError(response);
      expect(await eventBookings(eventId)).toEqual(before);
      await expectInventory(eventId, 10, 8);
    },
  );

  test('returns an API error for a nonexistent booking', async () => {
    expectJsonError(await cancel(randomUUID()).expect(404));
  });

  test('rejects a cancellation after the event starts', async () => {
    const eventId = await seedEvent({ started: true });
    const bookingId = await seedBooking(eventId, owner, 2);
    const before = await eventBookings(eventId);
    expectJsonError(await cancel(bookingId).expect(409));
    expect(await eventBookings(eventId)).toEqual(before);
    await expectInventory(eventId, 10, 8);
  });

  test('rejects an already cancelled booking and preserves its timestamp', async () => {
    const eventId = await seedEvent();
    const bookingId = await seedBooking(eventId, owner, 2, 'cancelled');
    const before = await eventBookings(eventId);
    expectJsonError(await cancel(bookingId).expect(409));
    expect(await eventBookings(eventId)).toEqual(before);
    await expectInventory(eventId, 10, 10);
  });
});

test('returns exactly the caller’s confirmed and cancelled bookings', async () => {
  const user = await seedAccount('customer');
  const eventId = await seedEvent();
  const confirmed = await seedBooking(eventId, user, 2);
  const cancelled = await seedBooking(eventId, user, 3, 'cancelled');
  await seedBooking(eventId, other, 1);
  await seedBooking(eventId, other, 2, 'cancelled');

  const response = await firstApi
    .get('/api/bookings/me')
    .set('Authorization', `Bearer ${user.token}`)
    .expect(200);
  expect(response.body.bookings).toHaveLength(2);
  expect(response.body.bookings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: confirmed, eventId, status: 'confirmed' }),
      expect.objectContaining({ id: cancelled, eventId, status: 'cancelled' }),
    ]),
  );
  await expectInventory(eventId, 10, 7);
});

test('orders My Bookings by bookedAt descending and ID ascending for tied timestamps', async () => {
  const user = await seedAccount('customer');
  const eventId = await seedEvent();
  const first = await seedBooking(eventId, user, 1);
  const second = await seedBooking(eventId, user, 1);
  const newest = await seedBooking(eventId, user, 1);
  await fixtures.query(
    `UPDATE bookings
     SET booked_at = CASE WHEN id = $1 THEN CURRENT_TIMESTAMP
                          ELSE CURRENT_TIMESTAMP - INTERVAL '1 day' END
     WHERE id = ANY($2::uuid[])`,
    [newest, [first, second, newest]],
  );

  const response = await firstApi
    .get('/api/bookings/me')
    .set('Authorization', `Bearer ${user.token}`)
    .expect(200);
  expect(response.body.bookings.map(({ id }: { id: string }) => id)).toEqual([
    newest,
    ...[first, second].sort(),
  ]);
});

test('rejects malformed IDs in booking and cancellation requests', async () => {
  expectJsonError(await book('invalid-uuid', 1).expect(400));
  expectJsonError(await cancel('invalid-uuid').expect(400));
});

async function runInEventLockOrder(
  eventId: string,
  calls: (() => Test)[],
  waitUntilStarted = false,
) {
  const blocker = await fixtures.connect();
  const pending: Promise<Response>[] = [];
  try {
    await blocker.query('BEGIN');
    await blocker.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [
      eventId,
    ]);
    if (waitUntilStarted) {
      await blocker.query(
        "UPDATE events SET starts_at = clock_timestamp() + INTERVAL '1 second' WHERE id = $1",
        [eventId],
      );
    }

    for (const [index, call] of calls.entries()) {
      let status: number | undefined;
      const response = call().then((result) => {
        status = result.status;
        return result;
      });
      pending.push(response);
      void response.catch(() => {});

      const pid = index === 0 ? firstPid : secondPid;
      const deadline = performance.now() + 1500;
      for (;;) {
        expect(
          status,
          'HTTP response before acquiring the event lock',
        ).toBeUndefined();
        const {
          rows: [session],
        } = await fixtures.query<{ waiting: boolean }>(
          'SELECT cardinality(pg_blocking_pids($1::int)) > 0 AS waiting',
          [pid],
        );
        if (session.waiting) break;
        expect(
          performance.now(),
          'The request should be waiting on a PostgreSQL lock',
        ).toBeLessThan(deadline);
        await delay(20);
      }
    }

    if (waitUntilStarted) {
      const {
        rows: [event],
      } = await blocker.query<{ upcoming: boolean }>(
        'SELECT starts_at > clock_timestamp() AS upcoming FROM events WHERE id = $1',
        [eventId],
      );
      expect(
        event.upcoming,
        'Event must still be upcoming when the request begins waiting',
      ).toBe(true);
      await blocker.query(
        'SELECT pg_sleep(GREATEST(0, EXTRACT(EPOCH FROM starts_at - clock_timestamp())) + 0.025) FROM events WHERE id = $1',
        [eventId],
      );
    }

    await blocker.query('COMMIT');
    return await Promise.all(pending);
  } finally {
    try {
      await blocker.query('ROLLBACK');
    } finally {
      blocker.release();
      await Promise.allSettled(pending);
    }
  }
}

describe('event-first concurrency', () => {
  test('serializes bookings on separate connections when combined requests exceed capacity', async () => {
    const eventId = await seedEvent({ capacity: 5 });
    const [first, second] = await runInEventLockOrder(eventId, [
      () => book(eventId, 4),
      () => book(eventId, 3, other, secondApi),
    ]);
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(await eventBookings(eventId)).toEqual([
      expect.objectContaining({ user_id: owner.id, tickets: 4 }),
    ]);
    await expectInventory(eventId, 5, 1);
  });

  test('restores inventory once across concurrent cancellations', async () => {
    const eventId = await seedEvent();
    const bookingId = await seedBooking(eventId, owner, 3);
    const responses = await runInEventLockOrder(eventId, [
      () => cancel(bookingId),
      () => cancel(bookingId, owner, secondApi),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 409]);
    expect(await eventBookings(eventId)).toEqual([
      expect.objectContaining({
        id: bookingId,
        status: 'cancelled',
        cancelled_at: expect.any(Date),
      }),
    ]);
    await expectInventory(eventId, 10, 10);
  });

  test('books seats restored by a cancellation ahead of it', async () => {
    const eventId = await seedEvent({ capacity: 4 });
    const bookingId = await seedBooking(eventId, owner, 4);
    const responses = await runInEventLockOrder(eventId, [
      () => cancel(bookingId),
      () => book(eventId, 2, other, secondApi),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 201]);
    expect(await eventBookings(eventId)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: bookingId, status: 'cancelled' }),
        expect.objectContaining({
          user_id: other.id,
          status: 'confirmed',
          tickets: 2,
        }),
      ]),
    );
    await expectInventory(eventId, 4, 2);
  });

  test('books against capacity committed by a seat addition ahead of it', async () => {
    const eventId = await seedEvent({ capacity: 2 });
    await seedBooking(eventId, owner, 2);
    const addition = () =>
      firstApi
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ seats: 3 });
    const responses = await runInEventLockOrder(eventId, [
      addition,
      () => book(eventId, 2, other, secondApi),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 201]);
    await expectInventory(eventId, 5, 1);
  });

  test('uses the locked price and preserves a historical price across a concurrent update', async () => {
    const eventId = await seedEvent({ price: 1500 });
    const oldBookingId = await seedBooking(eventId, owner, 2);
    const priceChange = () =>
      firstApi
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ ticketPriceMinor: 2500 });
    const responses = await runInEventLockOrder(eventId, [
      priceChange,
      () => book(eventId, 2, other, secondApi),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 201]);
    expect(await eventBookings(eventId)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: oldBookingId,
          total_price_minor: '3000',
        }),
        expect.objectContaining({
          user_id: other.id,
          total_price_minor: '5000',
        }),
      ]),
    );
    await expectInventory(eventId, 10, 6);
  });

  test('rejects a reschedule behind a booking that just committed', async () => {
    const eventId = await seedEvent();
    const {
      rows: [original],
    } = await fixtures.query('SELECT starts_at FROM events WHERE id = $1', [
      eventId,
    ]);
    const reschedule = () =>
      secondApi
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ startsAt: futureDate() });
    const responses = await runInEventLockOrder(eventId, [
      () => book(eventId, 2),
      reschedule,
    ]);
    expect(responses.map(({ status }) => status)).toEqual([201, 409]);
    const { rows } = await fixtures.query(
      'SELECT starts_at FROM events WHERE id = $1',
      [eventId],
    );
    expect(rows).toEqual([original]);
    await expectInventory(eventId, 10, 8);
  });

  test('rejects a deletion behind a booking that just committed', async () => {
    const eventId = await seedEvent();
    const deletion = () =>
      secondApi
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`);
    const responses = await runInEventLockOrder(eventId, [
      () => book(eventId, 2),
      deletion,
    ]);
    expect(responses.map(({ status }) => status)).toEqual([201, 409]);
    expect(await eventBookings(eventId)).toEqual([
      expect.objectContaining({ status: 'confirmed', tickets: 2 }),
    ]);
    await expectInventory(eventId, 10, 8);
  });

  test('returns not found when deletion commits before a waiting booking', async () => {
    const eventId = await seedEvent();
    const deletion = () =>
      firstApi
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`);
    const [deleted, rejected] = await runInEventLockOrder(eventId, [
      deletion,
      () => book(eventId, 2, other, secondApi),
    ]);
    expect(deleted.status).toBe(204);
    expect(rejected.status).toBe(404);
    expectJsonError(rejected);
    expect(await eventBookings(eventId)).toEqual([]);
    const { rows } = await fixtures.query(
      'SELECT id FROM events WHERE id = $1',
      [eventId],
    );
    expect(rows).toEqual([]);
  });

  test('rejects booking when the event starts while the request waits for the lock', async () => {
    const eventId = await seedEvent();
    const [response] = await runInEventLockOrder(
      eventId,
      [() => book(eventId, 1)],
      true,
    );
    expect(response.status).toBe(409);
    expect(await eventBookings(eventId)).toEqual([]);
    await expectInventory(eventId, 10, 10);
  });

  test('rejects cancellation when the event starts while the request waits for the lock', async () => {
    const eventId = await seedEvent();
    const bookingId = await seedBooking(eventId, owner, 2);
    const before = await eventBookings(eventId);
    const [response] = await runInEventLockOrder(
      eventId,
      [() => cancel(bookingId)],
      true,
    );
    expect(response.status).toBe(409);
    expect(await eventBookings(eventId)).toEqual(before);
    await expectInventory(eventId, 10, 8);
  });
});

test('a stale reviewed price rejects the booking before inventory or history changes', async () => {
  const eventId = await seedEvent({ price: 2500, capacity: 10 });
  await book(eventId, 2).set('X-Counterfoil-Price', '1.5').expect(400);
  await book(eventId, 2).set('X-Counterfoil-Price', '1500').expect(409);
  expect(await eventBookings(eventId)).toHaveLength(0);
  await expectInventory(eventId, 10, 10);
  await book(eventId, 2).set('X-Counterfoil-Price', '2500').expect(201);
  expect(await eventBookings(eventId)).toHaveLength(1);
});
