import { useState } from 'react';
import { Artwork, theme } from '../../components/Artwork';
import type { Booking, ProgrammeEvent } from '../../lib/api';
import { numbers, price, when } from '../../lib/format';

export function IssuedTicket({
  booking,
  event,
  cancel,
}: {
  booking: Booking;
  event?: ProgrammeEvent;
  cancel?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const cancelled = booking.status === 'cancelled';
  return (
    <article
      className={
        'issued ' + theme(event?.category) + (cancelled ? ' cancelled' : '')
      }
    >
      <div className="cover">
        <div>
          <p className="meta">{event?.category ?? 'Event ID'}</p>
          <h2>{event?.name ?? booking.eventId}</h2>
        </div>
        <Artwork category={event?.category} />
      </div>
      <div className="ticket-body">
        <div className="pair">
          <strong>
            {numbers.format(booking.tickets)}{' '}
            {booking.tickets === 1 ? 'ticket' : 'tickets'}
          </strong>
          <span className="stamp">{cancelled ? 'Cancelled' : 'Confirmed'}</span>
        </div>
        {event && (
          <>
            <p>{when(event.startsAt)}</p>
            <p>{event.venue}</p>
          </>
        )}
        <p className="ticket-caption">Booked {when(booking.bookedAt)}</p>
        {booking.cancelledAt && (
          <p className="ticket-caption">
            Cancelled {when(booking.cancelledAt)}
          </p>
        )}
      </div>
      <div className="receipt">
        <div className="pair">
          <span className="meta">Booking total</span>
          <strong
            className={
              booking.totalPriceMinor.length > 12 ? 'long-price' : undefined
            }
          >
            {price(booking.totalPriceMinor)}
          </strong>
        </div>
        <button
          className="disclose pair"
          aria-expanded={expanded}
          aria-controls={'details-' + booking.id}
          onClick={() => setExpanded(!expanded)}
        >
          Booking details <span aria-hidden="true">{expanded ? '−' : '+'}</span>
        </button>
        <div
          hidden={!expanded}
          id={'details-' + booking.id}
          className="reference"
        >
          <p className="meta">Booking reference</p>
          <p>{booking.id}</p>
          {event && (
            <>
              <p className="meta">Event code</p>
              <p>{event.eventCode}</p>
            </>
          )}
        </div>
        {cancel &&
          !cancelled &&
          event &&
          Date.parse(event.startsAt) > Date.now() && (
            <button className="cancel-action" onClick={cancel}>
              Cancel booking
            </button>
          )}
      </div>
    </article>
  );
}
