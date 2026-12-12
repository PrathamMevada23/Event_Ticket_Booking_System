import type { ProgrammeEvent } from '../lib/api';

const numbers = new Intl.NumberFormat('en-IN');
function price(paise: number) {
  const fraction = paise % 100;
  return (
    '₹' +
    numbers.format(Math.trunc(paise / 100)) +
    (fraction ? '.' + String(fraction).padStart(2, '0') : '')
  );
}
function ist(options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('en-IN', {
    ...options,
    timeZone: 'Asia/Kolkata',
  });
}
const weekday = ist({ weekday: 'short' });
const day = ist({ day: '2-digit' });
const month = ist({ month: 'short', year: 'numeric' });
const hour = ist({ hour: 'numeric', minute: '2-digit', hour12: true });

export function EventTicket({ event }: { event: ProgrammeEvent }) {
  const start = new Date(event.startsAt);
  const soldOut = event.availableSeats === 0;
  return (
    <article className="ticket">
      <time className="date meta" dateTime={event.startsAt}>
        <span>{weekday.format(start)}</span>
        <strong>{day.format(start)}</strong>
        <span>{month.format(start)}</span>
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
      <div className="stub">
        <strong>{price(event.ticketPriceMinor)}</strong>
        <div className="serial">
          <div className="bars" aria-hidden="true" />
          No. {event.eventCode}
        </div>
      </div>
    </article>
  );
}
