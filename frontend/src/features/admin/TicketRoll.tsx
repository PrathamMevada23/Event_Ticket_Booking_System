import { numbers } from '../../lib/format';

type Stock = { capacity: number; availableSeats: number; extension?: number };

export function TicketRoll({ capacity, availableSeats, extension = 0 }: Stock) {
  const total = capacity + extension;
  const percentage = (count: number) =>
    total ? (100 * count) / total + '%' : '0%';
  const label =
    numbers.format(availableSeats) +
    ' of ' +
    numbers.format(capacity) +
    ' available';
  return (
    <div
      className={total ? 'ticket-roll' : 'ticket-roll no-stock'}
      role="img"
      aria-label={
        extension
          ? label + ', plus ' + numbers.format(extension) + ' projected seats'
          : label
      }
    >
      <span style={{ width: percentage(availableSeats) }} />
      <span className="extension" style={{ width: percentage(extension) }} />
    </div>
  );
}

export function Counts({ capacity, availableSeats }: Stock) {
  return (
    <dl className={capacity >= 100000 ? 'counts large-counts' : 'counts'}>
      <div>
        <dt>Capacity</dt>
        <dd>{numbers.format(capacity)}</dd>
      </div>
      <div>
        <dt>Reserved</dt>
        <dd>{numbers.format(capacity - availableSeats)}</dd>
      </div>
      <div>
        <dt>Available</dt>
        <dd>{numbers.format(availableSeats)}</dd>
      </div>
    </dl>
  );
}
