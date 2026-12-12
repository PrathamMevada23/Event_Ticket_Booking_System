import { z } from 'zod';
import { maximumInventory } from '../events/events.schema.js';

export const bookingIdInput = z.uuid();

export const bookTicketsInput = z.strictObject({
  tickets: z.number().int().min(1).max(maximumInventory),
});
