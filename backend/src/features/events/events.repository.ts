import type { Pool, PoolClient } from 'pg';
import type { EventChanges, EventFilters, NewEvent } from './events.schema.js';

type Event = {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPriceMinor: number;
  capacity: number;
  availableSeats: number;
};

const eventColumns = `
  id, event_code AS "eventCode", name, venue, category, starts_at AS "startsAt",
  ticket_price_minor AS "ticketPriceMinor", capacity, available_seats AS "availableSeats"
`;

function literalSubstring(value: string | undefined) {
  return value === undefined ? null : `%${value.replace(/[!%_]/g, '!$&')}%`;
}

export async function findUpcomingEvents(
  pool: Pool,
  filters: EventFilters = {},
) {
  const { rows } = await pool.query<Event>(
    `SELECT ${eventColumns}
     FROM events
     WHERE starts_at > CURRENT_TIMESTAMP
       AND ($1::text IS NULL OR name ILIKE $1 ESCAPE '!')
       AND ($2::text IS NULL OR venue ILIKE $2 ESCAPE '!')
       AND ($3::text IS NULL OR lower(category) = lower($3))
       AND ($4::timestamptz IS NULL OR starts_at >= $4)
       AND ($5::timestamptz IS NULL OR starts_at <= $5)
       AND ($6::integer IS NULL OR ticket_price_minor >= $6)
       AND ($7::integer IS NULL OR ticket_price_minor <= $7)
     ORDER BY starts_at, id`,
    [
      literalSubstring(filters.name),
      literalSubstring(filters.venue),
      filters.category,
      filters.startDate,
      filters.endDate,
      filters.minPriceMinor,
      filters.maxPriceMinor,
    ],
  );
  return rows;
}

export async function insertEvent(pool: Pool, input: NewEvent) {
  const { rows } = await pool.query<Event>(
    `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price_minor, capacity, available_seats)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
     RETURNING ${eventColumns}`,
    [
      input.eventCode,
      input.name,
      input.venue,
      input.category,
      input.startsAt,
      input.ticketPriceMinor,
      input.capacity,
    ],
  );
  return rows[0];
}

export async function lockEvent(
  client: PoolClient,
  id: string,
  startsAt?: string,
) {
  const { rows } = await client.query<{
    capacity: number;
    availableSeats: number;
    ticketPriceMinor: number;
    startsAtChanged: boolean;
  }>(
    `SELECT capacity, available_seats AS "availableSeats", ticket_price_minor AS "ticketPriceMinor",
            ($2::timestamptz IS NOT NULL AND starts_at <> $2::timestamptz) AS "startsAtChanged"
     FROM events WHERE id = $1 FOR UPDATE`,
    [id, startsAt],
  );
  return rows[0] ?? null;
}

export async function hasBookingHistory(client: PoolClient, id: string) {
  const { rows } = await client.query<{ hasHistory: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM bookings WHERE event_id = $1) AS "hasHistory"',
    [id],
  );
  return rows[0].hasHistory;
}

export async function updateEventDetails(
  client: PoolClient,
  id: string,
  changes: EventChanges,
) {
  const { rows } = await client.query<Event>(
    `UPDATE events
     SET event_code = COALESCE($2, event_code), name = COALESCE($3, name),
         venue = COALESCE($4, venue), category = COALESCE($5, category),
         starts_at = COALESCE($6, starts_at), ticket_price_minor = COALESCE($7, ticket_price_minor)
     WHERE id = $1 RETURNING ${eventColumns}`,
    [
      id,
      changes.eventCode,
      changes.name,
      changes.venue,
      changes.category,
      changes.startsAt,
      changes.ticketPriceMinor,
    ],
  );
  return rows[0];
}

export async function deleteEventRecord(client: PoolClient, id: string) {
  await client.query('DELETE FROM events WHERE id = $1', [id]);
}

export async function incrementEventSeats(
  client: PoolClient,
  id: string,
  seats: number,
) {
  const { rows } = await client.query<Event>(
    `UPDATE events SET capacity = capacity + $2, available_seats = available_seats + $2
     WHERE id = $1 RETURNING ${eventColumns}`,
    [id, seats],
  );
  return rows[0];
}
