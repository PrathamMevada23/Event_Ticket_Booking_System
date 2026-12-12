import { useState } from 'react';
import { maximum, type ProgrammeEvent, type EventDetails } from '../../lib/api';
import { minor } from '../../lib/format';
import type { Controls } from './AdminDialog';

const labels = {
  eventCode: 'Event code',
  name: 'Event name',
  category: 'Category',
  venue: 'Venue',
  startsAt: 'Start date and time (IST)',
  ticketPriceMinor: 'Ticket price (₹)',
  capacity: 'Capacity',
};
type Key = keyof typeof labels;
const keys = Object.keys(labels) as Key[];
// Native datetime-local controls need a timezone-free value on the IST clock.
function istMinute(ms: number) {
  return new Date(ms + 330 * 60000).toISOString().slice(0, 16);
}
function initial(event?: ProgrammeEvent) {
  const price = event?.ticketPriceMinor;
  const start = event
    ? istMinute(Date.parse(event.startsAt))
    : istMinute(Date.now() + 86400000).slice(0, 10) + 'T19:00';
  return {
    eventCode: event?.eventCode ?? '',
    name: event?.name ?? '',
    category: event?.category ?? '',
    venue: event?.venue ?? '',
    startsAt: start,
    ticketPriceMinor:
      price === undefined
        ? ''
        : Math.floor(price / 100) + '.' + String(price % 100).padStart(2, '0'),
    capacity: '',
  };
}

export function EventForm({
  event,
  busy,
  save,
}: Controls & { event?: ProgrammeEvent }) {
  const [original] = useState(() => initial(event));
  const [fields, setFields] = useState(original);
  const [checked, setChecked] = useState(false);
  const [minimum, setMinimum] = useState(() => istMinute(Date.now() + 60000));
  function refreshMinimum() {
    setMinimum(istMinute(Date.now() + 60000));
  }
  const price = minor(fields.ticketPriceMinor);
  const capacity = Number(fields.capacity);
  const time = Date.parse(fields.startsAt + '+05:30');
  const errors: Partial<Record<Key, string>> = {};
  for (const key of keys) {
    if (!fields[key].trim()) errors[key] = 'Required';
  }
  if (
    !Number.isFinite(time) ||
    time <= Date.now() ||
    !/^\d{4}-/.test(fields.startsAt)
  )
    errors.startsAt = 'Choose a future date and time in IST.';
  if (!Number.isInteger(price) || price > maximum)
    errors.ticketPriceMinor =
      'Enter ₹0 to ₹2,14,74,836.47 with up to two decimal places.';
  if (event) delete errors.capacity;
  else if (!/^\d+$/.test(fields.capacity) || capacity > maximum)
    errors.capacity = 'Enter a whole number from 0 to 2,14,74,83,647.';
  const first = keys.find((key) => errors[key]);
  const changed = keys.some((key) => fields[key] !== original[key]);
  return (
    <form
      className="event-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setChecked(true);
        refreshMinimum();
        if (time <= Date.now()) {
          e.currentTarget
            .querySelector<HTMLInputElement>('#field-startsAt')
            ?.focus();
          return;
        }
        if (first) {
          document.getElementById('field-' + first)?.focus();
          return;
        }
        const details: EventDetails = {
          eventCode: fields.eventCode.trim().toUpperCase(),
          name: fields.name.trim(),
          category: fields.category.trim(),
          venue: fields.venue.trim(),
          startsAt:
            event && fields.startsAt === original.startsAt
              ? event.startsAt
              : new Date(time).toISOString(),
          ticketPriceMinor: price,
        };
        if (!event) {
          save({ kind: 'create', data: { ...details, capacity } });
          return;
        }
        const data = Object.fromEntries(
          Object.entries(details).filter(
            ([key, value]) => value !== event[key as keyof EventDetails],
          ),
        );
        if (Object.keys(data).length)
          save({ kind: 'edit', id: event.id, data });
        else setFields(original);
      }}
    >
      {keys.map((key) => {
        if (event && key === 'capacity') return null;
        const invalid = checked && !!errors[key];
        const id = 'field-' + key;
        return (
          <div key={key} className={'field ' + key}>
            <label htmlFor={id}>{labels[key]}</label>
            <input
              id={id}
              name={key}
              min={key === 'startsAt' ? minimum : undefined}
              onFocus={key === 'startsAt' ? refreshMinimum : undefined}
              required
              disabled={busy}
              type={key === 'startsAt' ? 'datetime-local' : 'text'}
              inputMode={
                key === 'capacity'
                  ? 'numeric'
                  : key === 'ticketPriceMinor'
                    ? 'decimal'
                    : undefined
              }
              value={fields[key]}
              onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
              aria-invalid={invalid}
              aria-describedby={invalid ? id + '-error' : undefined}
            />
            {invalid && <small id={id + '-error'}>{errors[key]}</small>}
          </div>
        );
      })}
      <button className="primary" disabled={busy || (!!event && !changed)}>
        {busy ? 'Saving…' : event ? 'Save changes' : 'Create event'}
      </button>
    </form>
  );
}
