import { useState } from 'react';
import { price, when } from '../../lib/format';
import { Modal } from '../../components/Modal';
import { ApiError, type Booking } from '../../lib/api';

export function Cancellation({
  booking,
  name,
  close,
  cancel,
  refresh,
}: {
  booking: Booking;
  name: string;
  close: () => void;
  cancel: () => Promise<void>;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    if (busy || error) return;
    setBusy(true);
    try {
      await cancel();
      close();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setError(
          reason.reason === 'The booking has already been cancelled'
            ? 'This booking was already cancelled.'
            : 'This booking can no longer be cancelled.',
        );
      } else if (
        reason instanceof ApiError &&
        [400, 403, 404].includes(reason.status)
      )
        setError('This booking is unavailable for cancellation.');
      else
        setError(
          'Couldn’t verify cancellation. Check the updated booking status before trying again.',
        );
    } finally {
      setBusy(false);
      refresh();
    }
  }
  return (
    <Modal label="Cancel booking" close={close} busy={busy}>
      <div className="desk">
        <h2>{name}</h2>
        <div className="booking-summary">
          <div className="pair">
            <span>Booking total</span>
            <strong
              className={
                booking.totalPriceMinor.length > 12 ? 'long-price' : undefined
              }
            >
              {price(booking.totalPriceMinor)}
            </strong>
          </div>
          <p>Booked {when(booking.bookedAt)}</p>
          <p className="serial">Ref. {booking.id}</p>
        </div>
        <p>
          Cancellation releases {booking.tickets}{' '}
          {booking.tickets === 1 ? 'seat' : 'seats'} for others to book. This
          cannot be undone.
        </p>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="primary" onClick={close}>
              Return to My Bookings
            </button>
          </>
        ) : (
          <>
            <button className="primary danger" disabled={busy} onClick={submit}>
              {busy ? 'Cancelling…' : 'Confirm cancellation'}
            </button>
            <button className="text-action" disabled={busy} onClick={close}>
              Keep booking
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
