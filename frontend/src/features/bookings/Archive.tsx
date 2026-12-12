import { useState, useSyncExternalStore } from 'react';
import type { Booking, ProgrammeEvent } from '../../lib/api';
import { numbers, price, when } from '../../lib/format';
import { theme } from '../../components/Artwork';
import { IssuedTicket } from './IssuedTicket';

const wide = '(min-width: 960px)';
function subscribe(update: () => void) {
  const media = window.matchMedia?.(wide);
  media?.addEventListener('change', update);
  return () => media?.removeEventListener('change', update);
}
function desktop() {
  return window.matchMedia?.(wide).matches ?? false;
}

const filters = ['all', 'confirmed', 'cancelled'] as const;
type Status = (typeof filters)[number];
type Props = {
  bookings: Booking[];
  events: Map<string, ProgrammeEvent>;
  cancel?: (booking: Booking) => void;
};

export function Archive({ bookings, events, cancel }: Props) {
  const split = useSyncExternalStore(subscribe, desktop);
  const [filter, setFilter] = useState<Status>('all');
  const [selection, select] = useState<string>();
  const matches =
    filter === 'all'
      ? bookings
      : bookings.filter((item) => item.status === filter);
  const current = matches.find((item) => item.id === selection) ?? matches[0];
  const confirmed = bookings.filter(
    (item) => item.status === 'confirmed',
  ).length;
  const counts = {
    all: bookings.length,
    confirmed,
    cancelled: bookings.length - confirmed,
  };

  function ticket(item: Booking) {
    return (
      <IssuedTicket
        key={item.id}
        booking={item}
        event={events.get(item.eventId)}
        cancel={cancel ? () => cancel(item) : undefined}
      />
    );
  }

  return (
    <div className={split ? 'archive split' : 'archive'}>
      <div className="archive-index">
        <fieldset className="status-filter">
          <legend className="sr-only">Booking status</legend>
          {filters.map((status) => (
            <label key={status}>
              <input
                type="radio"
                className="sr-only"
                name="status"
                value={status}
                checked={filter === status}
                onChange={() => setFilter(status)}
              />
              {status + ' ' + numbers.format(counts[status])}
            </label>
          ))}
        </fieldset>
        {!current ? (
          <p className="archive-empty" role="status">
            No {filter} bookings. Select All to see your full archive.
          </p>
        ) : split ? (
          <ul aria-label="Ticket archive" className="booking-list">
            {matches.map((item) => {
              const event = events.get(item.eventId);
              return (
                <li key={item.id}>
                  <button
                    className={theme(event?.category)}
                    aria-pressed={current.id === item.id}
                    aria-controls="preview"
                    onClick={() => select(item.id)}
                  >
                    <span className="meta">
                      {event ? when(event.startsAt) : 'Event ID'}
                    </span>
                    <strong>{event?.name ?? item.eventId}</strong>
                    <span className="row-price">
                      {price(item.totalPriceMinor)}
                    </span>
                    <span className="row-info">
                      {item.tickets} {item.tickets === 1 ? 'ticket' : 'tickets'}{' '}
                      · Ref. {item.id.slice(0, 8)}
                    </span>
                    <span className={'meta state-' + item.status}>
                      {item.status}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="collection">{matches.map(ticket)}</div>
        )}
      </div>
      {split && current && (
        <div
          id="preview"
          aria-live="polite"
          aria-label="Selected booking"
          role="region"
        >
          {ticket(current)}
        </div>
      )}
    </div>
  );
}
