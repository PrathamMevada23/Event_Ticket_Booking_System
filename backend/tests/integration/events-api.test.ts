import { randomBytes, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { signAccessToken } from '../../src/features/auth/auth-token.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getIntegrationDatabaseConfig());
const jwtSecret = randomBytes(32).toString('base64url');
const api = request(createApp({ pool, jwtSecret }));
const basePath = '/api/events';
let adminToken: string;
let customerToken: string;

beforeAll(async () => {
  [adminToken, customerToken] = await Promise.all([
    signAccessToken({ id: randomUUID(), role: 'admin' }, jwtSecret),
    signAccessToken({ id: randomUUID(), role: 'customer' }, jwtSecret),
  ]);
});

afterAll(() => pool.end());

function day(offset: number) {
  return new Date(Date.now() + offset * 86_400_000).toISOString();
}

function eventDetails() {
  return {
    eventCode: `EVT-${randomUUID().slice(0, 12)}`.toUpperCase(),
    name: 'Evening concert',
    venue: 'Main hall',
    category: 'concert',
    startsAt: day(7),
    ticketPriceMinor: 1500,
  };
}

function eventInput() {
  return { ...eventDetails(), capacity: 30 };
}

type EventInput = ReturnType<typeof eventInput>;

async function seedEvent(
  overrides: Partial<EventInput> = {},
  availableSeats?: number,
) {
  const event = { ...eventInput(), ...overrides };
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO events (event_code, name, venue, category, starts_at,
                         ticket_price_minor, capacity, available_seats)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      event.eventCode,
      event.name,
      event.venue,
      event.category,
      event.startsAt,
      event.ticketPriceMinor,
      event.capacity,
      availableSeats ?? event.capacity,
    ],
  );
  return { ...event, id: rows[0].id };
}

async function eventRows(eventId: string) {
  const { rows } = await pool.query('SELECT * FROM events WHERE id = $1', [
    eventId,
  ]);
  return rows;
}

async function seedBooking(eventId: string, status: 'confirmed' | 'cancelled') {
  const { rows: users } = await pool.query<{ id: string }>(
    'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
    [`events-${randomUUID()}@example.test`, 'test-fixture-hash'],
  );
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO bookings (event_id, user_id, tickets, total_price_minor, status, cancelled_at)
     VALUES ($1, $2, 2, 3000, $3,
             CASE WHEN $3 = 'cancelled' THEN CURRENT_TIMESTAMP END)
     RETURNING id`,
    [eventId, users[0].id, status],
  );
  return rows[0].id;
}

async function bookingRows(bookingId: string) {
  const { rows } = await pool.query('SELECT * FROM bookings WHERE id = $1', [
    bookingId,
  ]);
  return rows;
}

function adminRequest(method: 'post' | 'put' | 'delete', path: string) {
  return api[method](path).set('Authorization', `Bearer ${adminToken}`);
}

function read(path: string) {
  return api.get(path).set('Authorization', `Bearer ${customerToken}`);
}

function expectApiError(response: { body: unknown; text: string }) {
  expect(response.body).toEqual(
    expect.objectContaining({ error: expect.stringMatching(/\S/) }),
  );
  expect(response.text).not.toMatch(
    /23505|23503|events_event_code_key|bookings_event_id_fkey|duplicate key value|violates foreign key/,
  );
}

const eventId = randomUUID();
const eventPath = `${basePath}/${eventId}`;
const protectedRoutes = [
  ['post', basePath],
  ['get', basePath],
  ['get', `${basePath}/search`],
  ['put', eventPath],
  ['delete', eventPath],
  ['post', `${eventPath}/add-seats`],
] as const;
const writeRoutes = [
  ['post', basePath],
  ['put', eventPath],
  ['delete', eventPath],
  ['post', `${eventPath}/add-seats`],
] as const;

test.each(protectedRoutes)(
  '%s %s requires authentication',
  async (method, path) => {
    await api[method](path).expect(401);
  },
);

test.each(writeRoutes)('%s %s requires an admin', async (method, path) => {
  await api[method](path)
    .set('Authorization', `Bearer ${customerToken}`)
    .expect(403);
});

describe('event creation', () => {
  test('normalizes the code and initializes both inventory counts from capacity', async () => {
    const event = eventInput();
    const name = "O'Brien's recital";
    const response = await adminRequest('post', basePath)
      .send({ ...event, name, eventCode: ` ${event.eventCode.toLowerCase()} ` })
      .expect(201);

    expect(response.body.event).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        eventCode: event.eventCode,
        name,
        availableSeats: event.capacity,
      }),
    );

    const { rows } = await pool.query(
      `SELECT event_code, name, venue, category, starts_at, ticket_price_minor, capacity, available_seats
       FROM events WHERE event_code = $1`,
      [event.eventCode],
    );
    expect(rows).toEqual([
      {
        event_code: event.eventCode,
        name,
        venue: event.venue,
        category: event.category,
        starts_at: new Date(event.startsAt),
        ticket_price_minor: event.ticketPriceMinor,
        capacity: event.capacity,
        available_seats: event.capacity,
      },
    ]);
  });

  test('reports a conflict for an equivalent event code without inserting another event', async () => {
    const existing = await seedEvent();
    const response = await adminRequest('post', basePath)
      .send({
        ...eventInput(),
        eventCode: ` ${existing.eventCode.toLowerCase()} `,
      })
      .expect(409);
    expectApiError(response);
    const { rows } = await pool.query(
      'SELECT id FROM events WHERE event_code = $1',
      [existing.eventCode],
    );
    expect(rows).toEqual([{ id: existing.id }]);
  });

  test.each([
    'eventCode',
    'name',
    'venue',
    'category',
    'startsAt',
    'ticketPriceMinor',
    'capacity',
  ] as const)('requires %s', async (field) => {
    const input: Partial<EventInput> = eventInput();
    delete input[field];
    expectApiError(
      await adminRequest('post', basePath).send(input).expect(400),
    );
  });

  test.each([
    { field: 'eventCode', value: '   ' },
    { field: 'name', value: '   ' },
    { field: 'startsAt', value: 'invalid-date' },
    { field: 'startsAt', value: '2030-01-02T12:00:00' },
    { field: 'ticketPriceMinor', value: -1 },
    { field: 'ticketPriceMinor', value: 12.5 },
    { field: 'capacity', value: -1 },
    { field: 'capacity', value: 1.5 },
  ])('rejects invalid $field value $value', async ({ field, value }) => {
    const event = eventInput();
    expectApiError(
      await adminRequest('post', basePath)
        .send({ ...event, [field]: value })
        .expect(400),
    );
  });
});

describe('event updates', () => {
  test('updates details and normalizes the code while preserving inventory and booking history', async () => {
    const event = await seedEvent({ capacity: 10 }, 8);
    const bookingId = await seedBooking(event.id, 'confirmed');
    const originalBooking = await bookingRows(bookingId);
    const update = {
      ...eventDetails(),
      name: 'Matinee performance',
      venue: 'Garden hall',
      category: 'theatre',
      startsAt: event.startsAt,
    };
    await adminRequest('put', `${basePath}/${event.id}`)
      .send({
        ...update,
        eventCode: ` ${update.eventCode.toLowerCase()} `,
        ticketPriceMinor: 2500,
      })
      .expect(200);

    expect(await eventRows(event.id)).toEqual([
      expect.objectContaining({
        event_code: update.eventCode,
        name: update.name,
        venue: update.venue,
        category: update.category,
        starts_at: new Date(update.startsAt),
        ticket_price_minor: 2500,
        capacity: 10,
        available_seats: 8,
      }),
    ]);
    expect(await bookingRows(bookingId)).toEqual(originalBooking);
  });

  test('partially updates the start of an event without booking history', async () => {
    const event = await seedEvent();
    const startsAt = day(12);
    const before = await eventRows(event.id);
    const response = await adminRequest('put', `${basePath}/${event.id}`)
      .send({ startsAt })
      .expect(200);

    expect(response.body.event).toMatchObject({ id: event.id, startsAt });
    expect(await eventRows(event.id)).toEqual([
      { ...before[0], starts_at: new Date(startsAt) },
    ]);
  });

  test.each(['confirmed', 'cancelled'] as const)(
    'rejects a start change with %s booking history',
    async (status) => {
      const event = await seedEvent(
        { capacity: 10 },
        status === 'confirmed' ? 8 : 10,
      );
      const bookingId = await seedBooking(event.id, status);
      const originalEvent = await eventRows(event.id);
      const originalBooking = await bookingRows(bookingId);
      expectApiError(
        await adminRequest('put', `${basePath}/${event.id}`)
          .send({ startsAt: day(10) })
          .expect(409),
      );
      expect(await eventRows(event.id)).toEqual(originalEvent);
      expect(await bookingRows(bookingId)).toEqual(originalBooking);
    },
  );

  test.each([{}, { unknown: 'value' }])(
    'rejects update payload %j',
    async (body) => {
      const event = await seedEvent();
      expectApiError(
        await adminRequest('put', `${basePath}/${event.id}`)
          .send(body)
          .expect(400),
      );
    },
  );

  test('reports normalized duplicate codes without changing the target', async () => {
    const event = await seedEvent();
    const other = await seedEvent();
    const original = await eventRows(event.id);
    const update = eventDetails();
    expectApiError(
      await adminRequest('put', `${basePath}/${event.id}`)
        .send({ ...update, eventCode: ` ${other.eventCode.toLowerCase()} ` })
        .expect(409),
    );

    expect(await eventRows(event.id)).toEqual(original);
  });

  test.each(['capacity', 'availableSeats'] as const)(
    'rejects direct changes to %s',
    async (field) => {
      const event = await seedEvent({ capacity: 10 }, 8);
      const original = await eventRows(event.id);
      const update = eventDetails();
      expectApiError(
        await adminRequest('put', `${basePath}/${event.id}`)
          .send({ ...update, [field]: 7 })
          .expect(400),
      );

      expect(await eventRows(event.id)).toEqual(original);
    },
  );

  test('rejects an invalid updated price without modifying the event', async () => {
    const event = await seedEvent();
    const original = await eventRows(event.id);
    const update = eventDetails();
    expectApiError(
      await adminRequest('put', `${basePath}/${event.id}`)
        .send({ ...update, ticketPriceMinor: -1 })
        .expect(400),
    );
    expect(await eventRows(event.id)).toEqual(original);
  });
});

describe('event deletion', () => {
  test('deletes an event with no booking history', async () => {
    const event = await seedEvent();
    await adminRequest('delete', `${basePath}/${event.id}`).expect(204);
    expect(await eventRows(event.id)).toEqual([]);
  });

  test.each(['confirmed', 'cancelled'] as const)(
    'preserves an event with a %s booking',
    async (status) => {
      const event = await seedEvent(
        { capacity: 10 },
        status === 'confirmed' ? 8 : 10,
      );
      const bookingId = await seedBooking(event.id, status);
      const originalEvent = await eventRows(event.id);
      const originalBooking = await bookingRows(bookingId);
      expectApiError(
        await adminRequest('delete', `${basePath}/${event.id}`).expect(409),
      );
      expect(await eventRows(event.id)).toEqual(originalEvent);
      expect(await bookingRows(bookingId)).toEqual(originalBooking);
    },
  );
});

describe('event reads', () => {
  test('lists upcoming events, including sold-out events, and excludes started events', async () => {
    const future = await seedEvent();
    const soldOut = await seedEvent({}, 0);
    const started = await seedEvent({ startsAt: day(-1) });
    const { rows: upcoming } = await pool.query<{ id: string }>(
      'SELECT id FROM events WHERE starts_at > CURRENT_TIMESTAMP',
    );
    const response = await read(basePath).expect(200);
    const ids = response.body.events.map(({ id }: { id: string }) => id);

    expect(ids).toEqual(expect.arrayContaining([future.id, soldOut.id]));
    expect(ids).not.toContain(started.id);
    expect(ids.sort()).toEqual(upcoming.map(({ id }) => id).sort());
  });

  test.each([
    { filter: 'name', excluded: [0] },
    { filter: 'venue', excluded: [1] },
    { filter: 'category', excluded: [2] },
    { filter: 'date range', excluded: [3, 4] },
    { filter: 'price range', excluded: [5, 6] },
    { filter: 'combined filters', excluded: [0, 1, 2, 3, 4, 5, 6] },
  ] as const)('searches by $filter', async ({ filter, excluded }) => {
    const tag = randomUUID();
    const match = {
      name: `O'Brien recital ${tag}`,
      venue: `King's hall ${tag}`,
      category: 'concert',
      startsAt: day(7),
      ticketPriceMinor: 1500,
    };
    const expected = await seedEvent(match);
    const decoys = await Promise.all([
      seedEvent({ ...match, name: `Different ${tag}` }),
      seedEvent({ ...match, venue: `Other ${tag}` }),
      seedEvent({ ...match, category: 'sports' }),
      seedEvent({ ...match, startsAt: day(3) }),
      seedEvent({ ...match, startsAt: day(12) }),
      seedEvent({ ...match, ticketPriceMinor: 900 }),
      seedEvent({ ...match, ticketPriceMinor: 2100 }),
    ]);
    const filters = {
      name: { name: match.name },
      venue: { venue: match.venue },
      category: { category: match.category },
      'date range': { startDate: day(5), endDate: day(9) },
      'price range': { minPriceMinor: 1000, maxPriceMinor: 2000 },
    };
    const query =
      filter === 'combined filters'
        ? Object.assign({}, ...Object.values(filters))
        : filters[filter];
    const response = await read(`${basePath}/search`).query(query).expect(200);
    const ids = response.body.events.map(({ id }: { id: string }) => id);
    expect(ids).toContain(expected.id);
    for (const index of excluded) {
      expect(ids).not.toContain(decoys[index].id);
    }
  });

  test('matches literal case-insensitive substrings and compares category exactly', async () => {
    const tag = randomUUID();
    const name = `Recital 50%_ ${tag}`;
    const venue = `Main Hall ${tag}`;
    const matching = await seedEvent({ name, venue, category: 'Concert' });
    await seedEvent({
      name: `Recital 50AB ${tag}`,
      venue,
      category: 'Concert',
    });
    await seedEvent({ name, venue, category: 'Concert series' });
    await seedEvent({ name, venue: `Side room ${tag}`, category: 'Concert' });
    const response = await read(`${basePath}/search`)
      .query({
        name: `50%_ ${tag}`,
        venue: 'main hall',
        category: 'concert',
      })
      .expect(200);
    expect(response.body.events.map(({ id }: { id: string }) => id)).toEqual([
      matching.id,
    ]);
  });

  test.each(['', '/search'])(
    'orders upcoming events by start and ID through %s',
    async (path) => {
      const startsAt = day(4);
      const earlier = await seedEvent({ startsAt: day(2) });
      const first = await seedEvent({ startsAt });
      const second = await seedEvent({ startsAt });
      const past = await seedEvent({ startsAt: day(-2) });
      const response = await read(`${basePath}${path}`).expect(200);
      const fixtures = [past.id, earlier.id, first.id, second.id];
      const ids = response.body.events.map(({ id }: { id: string }) => id);
      expect(ids.filter((id: string) => fixtures.includes(id))).toEqual([
        earlier.id,
        ...[first.id, second.id].sort(),
      ]);
    },
  );

  test('includes exact date and price range boundaries', async () => {
    const startDate = day(5);
    const endDate = day(6);
    const name = `boundary-${randomUUID()}`;
    const first = await seedEvent({
      name,
      startsAt: startDate,
      ticketPriceMinor: 1000,
    });
    const last = await seedEvent({
      name,
      startsAt: endDate,
      ticketPriceMinor: 2000,
    });
    const response = await read(`${basePath}/search`)
      .query({
        name,
        startDate,
        endDate,
        minPriceMinor: 1000,
        maxPriceMinor: 2000,
      })
      .expect(200);
    expect(response.body.events.map(({ id }: { id: string }) => id)).toEqual([
      first.id,
      last.id,
    ]);
  });

  test('passes a quoted name to PostgreSQL as a search parameter', async () => {
    const name = `O'Brien recital ${randomUUID()}`;
    await seedEvent({ name });
    const query = vi.spyOn(Client.prototype, 'query');

    try {
      await read(`${basePath}/search`).query({ name }).expect(200);
      const calls: readonly (readonly unknown[])[] = query.mock.calls;
      expect(
        calls.some(([statement, values]) => {
          const config =
            typeof statement === 'string'
              ? { text: statement, values }
              : statement;
          return (
            config !== null &&
            typeof config === 'object' &&
            'text' in config &&
            typeof config.text === 'string' &&
            !config.text.includes(name) &&
            'values' in config &&
            Array.isArray(config.values) &&
            config.values.some(
              (value: unknown) =>
                typeof value === 'string' && value.includes(name),
            )
          );
        }),
      ).toBe(true);
    } finally {
      query.mockRestore();
    }
  });

  test.each([
    { startDate: 'invalid-date' },
    { startDate: '2030-01-02T12:00:00' },
    { startDate: day(8), endDate: day(4) },
    { minPriceMinor: -1 },
    { minPriceMinor: 2000, maxPriceMinor: 1000 },
  ])('rejects an invalid search range %j', async (query) => {
    expectApiError(await read(`${basePath}/search`).query(query).expect(400));
  });
});

describe('adding seats', () => {
  test('applies both concurrent additions to capacity and availability and preserves bookings', async () => {
    const event = await seedEvent({ capacity: 10 }, 8);
    const bookingId = await seedBooking(event.id, 'confirmed');
    const originalBooking = await bookingRows(bookingId);
    const path = `${basePath}/${event.id}/add-seats`;
    const responses = await Promise.all([
      adminRequest('post', path).send({ seats: 3 }),
      adminRequest('post', path).send({ seats: 5 }),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(await eventRows(event.id)).toEqual([
      expect.objectContaining({ capacity: 18, available_seats: 16 }),
    ]);
    expect(await bookingRows(bookingId)).toEqual(originalBooking);
  });

  test('rejects inventory overflow without changing either count', async () => {
    const event = await seedEvent({ capacity: 2_147_483_647 }, 10);
    const original = await eventRows(event.id);
    expectApiError(
      await adminRequest('post', `${basePath}/${event.id}/add-seats`)
        .send({ seats: 1 })
        .expect(400),
    );
    expect(await eventRows(event.id)).toEqual(original);
  });

  test.each([{}, { seats: 0 }, { seats: -1 }, { seats: 1.5 }, { seats: '2' }])(
    'rejects invalid seat quantities %j without changing inventory',
    async (payload) => {
      const event = await seedEvent();
      const original = await eventRows(event.id);
      expectApiError(
        await adminRequest('post', `${basePath}/${event.id}/add-seats`)
          .send(payload)
          .expect(400),
      );
      expect(await eventRows(event.id)).toEqual(original);
    },
  );
});

const validUpdate = eventDetails();
const idRoutes = [
  ['put', '', validUpdate],
  ['delete', '', undefined],
  ['post', '/add-seats', { seats: 2 }],
] as const;

describe.each(idRoutes)('%s /api/events/:id%s', (method, suffix, payload) => {
  test.each([
    { reason: 'malformed ID', id: 'bad-id', status: 400 },
    { reason: 'unknown ID', id: randomUUID(), status: 404 },
  ])('returns a JSON error for a $reason', async ({ id, status }) => {
    const call = adminRequest(method, `${basePath}/${id}${suffix}`);
    if (payload) call.send(payload);
    const response = await call.expect(status).expect('Content-Type', /json/);
    expectApiError(response);
  });
});
