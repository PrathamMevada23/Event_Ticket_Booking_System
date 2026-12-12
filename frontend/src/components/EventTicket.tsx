import type { ProgrammeEvent } from '../lib/api';

import { numbers, price, ist } from '../lib/format';
import { Artwork, theme } from './Artwork';
const weekday = ist({ weekday: 'short' });
const day = ist({ day: '2-digit' });
const month = ist({ month: 'short', year: 'numeric' });
const hour = ist({ hour: 'numeric', minute: '2-digit', hour12: true });

export function EventTicket({
  event,
  book,
  disabled,
}: {
  event: ProgrammeEvent;
  book: () => void;
  disabled: boolean;
}) {
  const start = new Date(event.startsAt);
  const soldOut = event.availableSeats === 0;
  return (
    <article className={'ticket ' + theme(event.category)}>
      <time className="date meta" dateTime={event.startsAt}>
        <span>{weekday.format(start)}</span>
        <strong>{day.format(start)}</strong>
        <span>{month.format(start)}</span>
        <Artwork category={event.category} />
      </time>
      <div className="details">
        <div className="meta">{event.category}</div>
        <h2>{event.name}</h2>
        <p>
          {event.venue} <span aria-hidden="true">·</span>{' '}
          <span className="whitespace-nowrap">
            {hour.format(start).toUpperCase()} IST
          </span>
        </p>
        <div className={'inventory meta' + (soldOut ? ' sold' : '')}>
          {soldOut ? 'Sold out · ' : ''}
          {numbers.format(event.availableSeats)} of{' '}
          {numbers.format(event.capacity)} left
        </div>
      </div>
      <Artwork category={event.category} />
      <div className="stub">
        <strong>{price(event.ticketPriceMinor)}</strong>
        <div className="serial">No. {event.eventCode}</div>
        <button
          className="primary"
          disabled={soldOut || disabled || start.getTime() <= Date.now()}
          onClick={book}
          aria-label={'Book ' + event.name}
        >
          Book <span aria-hidden="true">↗</span>
        </button>
      </div>
    </article>
  );
}
