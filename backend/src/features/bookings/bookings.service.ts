import type { Pool, PoolClient } from 'pg';
import { withTransaction } from '../../database/transaction.js';
import { lockEvent } from '../events/events.repository.js';
import {
  changeAvailableSeats,
  findOwnedBookingEvent,
  insertBooking,
  isEventUpcoming,
  lockOwnedBooking,
  markBookingCancelled,
} from './bookings.repository.js';

type BookingFailure =
  | 'eventMissing'
  | 'bookingMissing'
  | 'eventStarted'
  | 'insufficientSeats'
  | 'priceChanged'
  | 'alreadyCancelled';

export class BookingError extends Error {
  constructor(readonly reason: BookingFailure) {
    super(reason);
  }
}

async function requireUpcomingEvent(client: PoolClient, eventId: string) {
  // This statement must run after lock acquisition so time spent waiting counts.
  if (!(await isEventUpcoming(client, eventId))) {
    throw new BookingError('eventStarted');
  }
}

export function bookTickets(
  pool: Pool,
  eventId: string,
  userId: string,
  tickets: number,
  reviewedPrice?: number,
) {
  return withTransaction(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (!event) throw new BookingError('eventMissing');
    await requireUpcomingEvent(client, eventId);
    if (reviewedPrice !== undefined && event.ticketPriceMinor !== reviewedPrice)
      throw new BookingError('priceChanged');
    if (tickets > event.availableSeats)
      throw new BookingError('insufficientSeats');

    const totalPriceMinor = (
      BigInt(tickets) * BigInt(event.ticketPriceMinor)
    ).toString();
    await changeAvailableSeats(client, eventId, -tickets);
    return insertBooking(client, { eventId, userId, tickets, totalPriceMinor });
  });
}

export function cancelBooking(pool: Pool, id: string, userId: string) {
  return withTransaction(pool, async (client) => {
    // Discover the parent without taking a booking lock ahead of the event lock.
    const eventId = await findOwnedBookingEvent(client, id, userId);
    if (!eventId || !(await lockEvent(client, eventId))) {
      throw new BookingError('bookingMissing');
    }
    const booking = await lockOwnedBooking(client, id, userId, eventId);
    if (!booking) throw new BookingError('bookingMissing');
    if (booking.status === 'cancelled')
      throw new BookingError('alreadyCancelled');
    await requireUpcomingEvent(client, eventId);

    await changeAvailableSeats(client, eventId, booking.tickets);
    return markBookingCancelled(client, id);
  });
}
