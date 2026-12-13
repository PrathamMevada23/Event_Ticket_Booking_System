import { useState } from 'react';
import { Artwork, theme } from '../../components/Artwork';
import { Modal } from '../../components/Modal';
import { ApiError, type Booking, type ProgrammeEvent } from '../../lib/api';
import { price, when, numbers } from '../../lib/format';
import { IssuedTicket } from './IssuedTicket';

type Props = {
  initial: ProgrammeEvent;
  close: () => void;
  archive: () => void;
  latest: () => Promise<ProgrammeEvent | undefined>;
  book: (tickets: number, reviewedPrice: number) => Promise<Booking>;
  refresh: () => void;
};

export function Reservation({
  initial,
  close,
  latest,
  book,
  archive,
  refresh,
}: Props) {
  const [event, setEvent] = useState(initial);
  const [input, setInput] = useState('1');
  const [offerRemaining, setOfferRemaining] = useState(false);
  const quantity = /^\d+$/.test(input) ? Number(input) : 0;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [issued, setIssued] = useState<Booking>();
  const available = event.availableSeats;
  const invalid = quantity < 1 || quantity > available;
  const estimate =
    BigInt(event.ticketPriceMinor) * BigInt(invalid ? 0 : quantity);

  function stop(message: string) {
    setNotice(message);
    setBlocked(true);
  }
  function review(next: ProgrammeEvent | undefined, conflict = false) {
    if (!next) {
      stop('This event is no longer available.');
      return false;
    }
    if (Date.parse(next.startsAt) <= Date.now()) {
      stop('This event has already started.');
      return false;
    }
    setEvent(next);
    if (!next.availableSeats) {
      stop('Sold out. No tickets remain.');
      return false;
    }
    const repriced = next.ticketPriceMinor !== event.ticketPriceMinor;
    const changed =
      next.startsAt !== event.startsAt ||
      next.name !== event.name ||
      next.venue !== event.venue;
    if (repriced || changed || conflict || quantity > next.availableSeats) {
      const warning = repriced
        ? 'Price changed from ' +
          price(event.ticketPriceMinor) +
          ' to ' +
          price(next.ticketPriceMinor) +
          '.'
        : changed
          ? 'The event details changed.'
          : 'Availability changed.';
      const remaining = next.availableSeats;
      const instruction =
        quantity > remaining
          ? ' You requested ' +
            numbers.format(quantity) +
            ' tickets. Only ' +
            numbers.format(remaining) +
            ' left.'
          : ' Review your selection before confirming.';
      setOfferRemaining(quantity > remaining);
      setNotice(warning + instruction);
      return false;
    }
    return true;
  }

  async function submit() {
    if (busy || blocked || invalid || offerRemaining) return;
    setBusy(true);
    setNotice('');
    let submitted = false;
    try {
      // A preflight catches visible changes. Only the POST decides the final outcome.
      if (!review(await latest())) return;
      submitted = true;
      const result = await book(quantity, event.ticketPriceMinor);
      setIssued(result);
      refresh();
    } catch (error) {
      if (!submitted) {
        setNotice(
          'Couldn’t check availability. No booking request was submitted. Please try again.',
        );
        return;
      }
      const status = error instanceof ApiError ? error.status : 0;
      if (
        status === 409 &&
        error instanceof ApiError &&
        ['Not enough seats are available', 'The ticket price changed'].includes(
          error.reason ?? '',
        )
      ) {
        try {
          review(await latest(), true);
        } catch {
          stop(
            'Availability changed. Return to events to refresh the programme.',
          );
        }
      } else {
        refresh();
        if (status === 404) stop('This event is no longer available.');
        else if (
          status === 409 &&
          error instanceof ApiError &&
          error.reason === 'The event has already started'
        )
          stop('The event has already started.');
        else if ([400, 401, 403, 409].includes(status))
          stop(
            'Booking was declined. Return to events and review the latest details.',
          );
        else {
          setUncertain(true);
          stop(
            'We couldn’t verify the booking outcome. Check My Bookings before trying again. Similar bookings may be from earlier requests.',
          );
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      label={issued ? 'Issued ticket' : 'Reservation desk'}
      close={close}
      busy={busy}
      hasReturn={blocked && !uncertain}
    >
      {issued ? (
        <div className="issuance">
          <p role="status" className="sr-only">
            Ticket issued
          </p>
          <IssuedTicket event={event} booking={issued} />
          {BigInt(issued.totalPriceMinor) !== estimate && (
            <p role="status">
              The final total differs from the estimate of {price(estimate)}.
            </p>
          )}
          <button className="primary" onClick={archive}>
            My Bookings →
          </button>
        </div>
      ) : (
        <div className="desk reservation">
          <div className={'reservation-print ' + theme(event.category)}>
            <div className="meta">
              {event.category} / {event.eventCode}
            </div>
            <h2>{event.name}</h2>
            <Artwork category={event.category} />
            <p>{when(event.startsAt)}</p>
            <p>{event.venue}</p>
          </div>
          <div className="reservation-controls">
            <h3>Your reservation</h3>
            {notice && <p role="alert">{notice}</p>}
            {blocked ? (
              <button className="primary" onClick={uncertain ? archive : close}>
                {uncertain ? 'Check My Bookings' : 'Back to events'}
              </button>
            ) : (
              <>
                <div className="pair availability">
                  <span>{price(event.ticketPriceMinor)} each</span>
                  <span>{numbers.format(available)} left</span>
                </div>
                {offerRemaining ? (
                  <button
                    className="outline-button"
                    onClick={() => {
                      setInput(String(available));
                      setOfferRemaining(false);
                      setNotice('');
                    }}
                  >
                    Use {available} remaining{' '}
                    {available === 1 ? 'ticket' : 'tickets'}
                  </button>
                ) : (
                  <>
                    <div className="pair">
                      <strong>Tickets</strong>
                      <div className="stepper">
                        <button
                          aria-label="Decrease tickets"
                          disabled={busy || invalid || quantity <= 1}
                          onClick={() => setInput(String(quantity - 1))}
                        >
                          −
                        </button>
                        <input
                          aria-label="Ticket quantity"
                          inputMode="numeric"
                          value={input}
                          onChange={(e) => setInput(e.target.value)}
                          disabled={busy}
                          aria-invalid={invalid}
                          aria-describedby={
                            invalid ? 'quantity-error' : undefined
                          }
                          style={{
                            width:
                              Math.min(12, Math.max(4, input.length + 2)) +
                              'ch',
                          }}
                        />
                        <button
                          aria-label="Increase tickets"
                          disabled={busy || invalid || quantity >= available}
                          onClick={() => setInput(String(quantity + 1))}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    {invalid && (
                      <p role="alert" id="quantity-error">
                        Enter a whole number from 1 to{' '}
                        {numbers.format(available)}.
                      </p>
                    )}
                    <div className="pair total" aria-live="polite">
                      <span>Total</span>
                      <strong
                        className={
                          estimate >= 1000000000000n ? 'long-price' : undefined
                        }
                      >
                        {invalid ? '—' : price(estimate)}
                      </strong>
                    </div>
                    <p className="fine">
                      Price and availability are subject to confirmation.
                    </p>
                    <button
                      className="primary"
                      disabled={busy || invalid}
                      onClick={submit}
                    >
                      {busy ? 'Checking booking…' : 'Confirm booking'}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
