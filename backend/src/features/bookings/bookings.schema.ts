import { z } from 'zod';
import { maximumInventory } from '../events/events.schema.js';

export const bookingIdInput = z.uuid();

export const bookTicketsInput = z.strictObject({
  tickets: z.number().int().min(1).max(maximumInventory),
});

export const reviewedPriceInput = z
  .string()
  .regex(/^(0|[1-9][0-9]*)$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(maximumInventory))
  .optional();
