import type { Pool, PoolClient } from 'pg';

type Booking = {
  id: string;
  eventId: string;
  tickets: number;
  totalPriceMinor: string;
  status: 'confirmed' | 'cancelled';
  bookedAt: Date;
  cancelledAt: Date | null;
};

const bookingColumns = `
  id, event_id AS "eventId", tickets, total_price_minor::text AS "totalPriceMinor",
  status, booked_at AS "bookedAt", cancelled_at AS "cancelledAt"
`;

export async function isEventUpcoming(client: PoolClient, eventId: string) {
  const { rows } = await client.query<{ upcoming: boolean }>(
    'SELECT starts_at > clock_timestamp() AS upcoming FROM events WHERE id = $1',
    [eventId],
  );
  return rows[0].upcoming;
}

export async function changeAvailableSeats(
  client: PoolClient,
  eventId: string,
  change: number,
) {
  await client.query(
    'UPDATE events SET available_seats = available_seats + $2 WHERE id = $1',
    [eventId, change],
  );
}

export async function insertBooking(
  client: PoolClient,
  input: {
    eventId: string;
    userId: string;
    tickets: number;
    totalPriceMinor: string;
  },
) {
  const { rows } = await client.query<Booking>(
    `INSERT INTO bookings (event_id, user_id, tickets, total_price_minor)
     VALUES ($1, $2, $3, $4)
     RETURNING ${bookingColumns}`,
    [input.eventId, input.userId, input.tickets, input.totalPriceMinor],
  );
  return rows[0];
}

export async function findOwnedBookingEvent(
  client: PoolClient,
  id: string,
  userId: string,
) {
  const { rows } = await client.query<{ eventId: string }>(
    'SELECT event_id AS "eventId" FROM bookings WHERE id = $1 AND user_id = $2',
    [id, userId],
  );
  return rows[0]?.eventId;
}

export async function lockOwnedBooking(
  client: PoolClient,
  id: string,
  userId: string,
  eventId: string,
) {
  const { rows } = await client.query<Pick<Booking, 'status' | 'tickets'>>(
    `SELECT status, tickets FROM bookings
     WHERE id = $1 AND user_id = $2 AND event_id = $3 FOR UPDATE`,
    [id, userId, eventId],
  );
  return rows[0] ?? null;
}

export async function markBookingCancelled(client: PoolClient, id: string) {
  const { rows } = await client.query<Booking>(
    `UPDATE bookings SET status = 'cancelled', cancelled_at = clock_timestamp()
     WHERE id = $1 RETURNING ${bookingColumns}`,
    [id],
  );
  return rows[0];
}

export async function findUserBookings(pool: Pool, userId: string) {
  const { rows } = await pool.query<Booking>(
    `SELECT ${bookingColumns}
     FROM bookings WHERE user_id = $1
     ORDER BY booked_at DESC, id ASC`,
    [userId],
  );
  return rows;
}
