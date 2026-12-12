import { useState } from 'react';
import { maximum, type ProgrammeEvent } from '../../lib/api';
import { numbers } from '../../lib/format';
import type { Controls } from './AdminDialog';
import { TicketRoll } from './TicketRoll';

export function AddSeats({
  event,
  busy,
  save,
}: Controls & { event: ProgrammeEvent }) {
  const [value, setValue] = useState('1');
  const seats = Number(value);
  const { capacity, availableSeats } = event;
  const remaining = maximum - capacity;
  const valid = /^\d+$/.test(value) && seats > 0 && seats <= remaining;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save({ kind: 'add', id: event.id, data: { seats } });
      }}
    >
      <dl className="pair tally">
        <div>
          <dt>Current capacity</dt>
          <dd>{numbers.format(capacity)}</dd>
        </div>
        <div>
          <dt>Available now</dt>
          <dd>{numbers.format(availableSeats)}</dd>
        </div>
      </dl>
      <label htmlFor="extension">Additional seats</label>
      <input
        id="extension"
        disabled={busy}
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-invalid={!valid}
        aria-describedby={!valid ? 'seat-limit' : undefined}
      />
      {!valid && (
        <p id="seat-limit" role="alert">
          Enter a whole number from 1 to {numbers.format(remaining)}.
        </p>
      )}
      <div aria-live="polite">
        {valid && (
          <div className="projection">
            <div className="meta">
              Preview <span>+{numbers.format(seats)} proposed</span>
            </div>
            <TicketRoll {...event} extension={seats} />
            <dl className="pair tally">
              <div>
                <dt>Projected capacity</dt>
                <dd>{numbers.format(capacity + seats)}</dd>
              </div>
              <div>
                <dt>Projected availability</dt>
                <dd>{numbers.format(availableSeats + seats)}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
      <small>
        New reservations may change availability before confirmation.
      </small>
      <button className="primary" disabled={busy || !valid}>
        {busy ? 'Adding seats…' : 'Confirm addition'}
      </button>
    </form>
  );
}
