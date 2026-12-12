import { z } from 'zod';

export const maximumInventory = 2_147_483_647;

const nonnegativeInteger = z.number().int().min(0).max(maximumInventory);
const nonblank = z.string().trim().min(1);
const startsAt = z.iso
  .datetime({ offset: true })
  .refine(
    (value) =>
      !value.startsWith('0000-') &&
      /(?:Z|[+-](?:0\d|1[0-5]):[0-5]\d)$/.test(value),
  );

const eventDetails = z.strictObject({
  eventCode: nonblank.toUpperCase(),
  name: nonblank,
  venue: nonblank,
  category: nonblank,
  startsAt,
  ticketPriceMinor: nonnegativeInteger,
});

export const createEventInput = eventDetails.extend({
  capacity: nonnegativeInteger,
});
export const updateEventInput = eventDetails
  .partial()
  .refine((input) => Object.values(input).some((value) => value !== undefined));
export const eventIdInput = z.uuid();
export const addSeatsInput = z.strictObject({
  seats: nonnegativeInteger.min(1),
});

const priceFilter = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(nonnegativeInteger);

function isReversedDateRange(start: string, end: string) {
  const wholeMilliseconds = Date.parse(start) - Date.parse(end);
  if (wholeMilliseconds !== 0) return wholeMilliseconds > 0;

  // Preserve the ordering of ISO fractions finer than JavaScript's millisecond precision.
  const fraction = (value: string) =>
    /\.(\d+)/.exec(value)?.[1].replace(/0+$/, '') ?? '';
  return fraction(start) > fraction(end);
}

export const searchEventsInput = z
  .strictObject({
    name: nonblank.optional(),
    venue: nonblank.optional(),
    category: nonblank.optional(),
    startDate: startsAt.optional(),
    endDate: startsAt.optional(),
    minPriceMinor: priceFilter.optional(),
    maxPriceMinor: priceFilter.optional(),
  })
  .refine(
    ({ startDate, endDate }) =>
      startDate === undefined ||
      endDate === undefined ||
      !isReversedDateRange(startDate, endDate),
  )
  .refine(
    ({ minPriceMinor, maxPriceMinor }) =>
      minPriceMinor === undefined ||
      maxPriceMinor === undefined ||
      minPriceMinor <= maxPriceMinor,
  );

export type NewEvent = z.infer<typeof createEventInput>;
export type EventChanges = z.infer<typeof updateEventInput>;
export type EventFilters = z.infer<typeof searchEventsInput>;
