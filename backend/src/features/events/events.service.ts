import { DatabaseError, type Pool, type PoolClient } from 'pg';
import { withTransaction } from '../../database/transaction.js';
import {
  deleteEventRecord,
  hasBookingHistory,
  incrementEventSeats,
  insertEvent,
  lockEvent,
  updateEventDetails,
} from './events.repository.js';
import {
  maximumInventory,
  type EventChanges,
  type NewEvent,
} from './events.schema.js';

type EventFailure =
  | 'missing'
  | 'duplicateCode'
  | 'bookingsExist'
  | 'startLocked'
  | 'seatOverflow';

export class EventError extends Error {
  constructor(readonly reason: EventFailure) {
    super(reason);
  }
}

async function checkEventCode<Result>(work: () => Promise<Result>) {
  try {
    return await work();
  } catch (error) {
    if (
      error instanceof DatabaseError &&
      error.code === '23505' &&
      error.constraint === 'events_event_code_key'
    ) {
      throw new EventError('duplicateCode');
    }
    throw error;
  }
}

export function createEvent(pool: Pool, input: NewEvent) {
  return checkEventCode(() => insertEvent(pool, input));
}

async function requireLockedEvent(
  client: PoolClient,
  id: string,
  startsAt?: string,
) {
  const event = await lockEvent(client, id, startsAt);
  if (!event) throw new EventError('missing');
  return event;
}

export function updateEvent(pool: Pool, id: string, changes: EventChanges) {
  return checkEventCode(() =>
    withTransaction(pool, async (client) => {
      const event = await requireLockedEvent(client, id, changes.startsAt);
      // Read booking history after acquiring the event lock so this statement sees any prior commit.
      if (event.startsAtChanged && (await hasBookingHistory(client, id))) {
        throw new EventError('startLocked');
      }
      return updateEventDetails(client, id, changes);
    }),
  );
}

export function deleteEvent(pool: Pool, id: string) {
  return withTransaction(pool, async (client) => {
    await requireLockedEvent(client, id);
    if (await hasBookingHistory(client, id))
      throw new EventError('bookingsExist');
    await deleteEventRecord(client, id);
  });
}

export function addEventSeats(pool: Pool, id: string, seats: number) {
  return withTransaction(pool, async (client) => {
    const event = await requireLockedEvent(client, id);
    if (seats > maximumInventory - event.capacity)
      throw new EventError('seatOverflow');
    return incrementEventSeats(client, id, seats);
  });
}
