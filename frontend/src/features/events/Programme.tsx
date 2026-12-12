import { useState, useEffect } from 'react';
import { EventTicket } from '../../components/EventTicket';
import { IssuedTicket } from '../bookings/IssuedTicket';
import { Reservation } from '../bookings/Reservation';
import { Cancellation } from '../bookings/Cancellation';
import type { Booking, ProgrammeEvent, Session } from '../../lib/api';
import { Filters, initialFilters, searchParams } from './Filters';
import { useCustomer } from './useCustomer';

type Props = {
  session: Session;
  endSession: (expired: boolean) => void;
  archive: boolean;
  openArchive: () => void;
};

export function Programme({
  session,
  endSession,
  archive,
  openArchive,
}: Props) {
  const customer = useCustomer(session.token, endSession, archive);
  const { events, bookings, search, eventError, historyError, refresh } =
    customer;
  const [values, setValues] = useState(initialFilters);
  const { query, url, error } = searchParams(values);
  const [matches, setMatches] = useState<ProgrammeEvent[]>();
  const [searchError, setSearchError] = useState(false);
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<ProgrammeEvent>();
  const [cancel, setCancel] = useState<Booking>();
  const [, tick] = useState(0);

  useEffect(() => {
    if (archive || error) {
      setPending(false);
      setSearchError(false);
      return;
    }
    history.replaceState(null, '', '/events' + (url ? '?' + url : ''));
    setSearchError(false);
    if (!query) {
      setMatches(undefined);
      setPending(false);
      return;
    }
    const controller = new AbortController();
    setPending(true);
    const timer = setTimeout(async () => {
      try {
        const items = await search(query, controller.signal);
        if (!controller.signal.aborted) setMatches(items);
      } catch {
        if (!controller.signal.aborted) setSearchError(true);
      } finally {
        if (!controller.signal.aborted) setPending(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [archive, query, url, error, events, search]);

  const list = query ? matches : events;
  const data = archive ? bookings : list;
  const byId = new Map(events?.map((event) => [event.id, event]));
  const categories = [
    ...new Set(
      [...(events ?? []).map((e) => e.category), values.category].filter(
        Boolean,
      ),
    ),
  ].sort();
  const failure = archive
    ? historyError
    : eventError || (searchError ? 'Couldn’t load search results.' : '');
  // Wake up when a displayed event starts, without polling the API.
  useEffect(() => {
    const now = Date.now();
    let next = Infinity;
    for (const event of [...(events ?? []), ...(matches ?? [])]) {
      const time = Date.parse(event.startsAt);
      if (time > now) next = Math.min(next, time);
    }
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(
      () => tick((n) => n + 1),
      Math.min(next - now + 1, 2147483647),
    );
    return () => clearTimeout(timer);
  });

  return (
    <section className="programme">
      <div className="programme-heading flex items-end justify-between">
        <h1 tabIndex={-1}>
          {archive ? 'My Bookings' : 'Upcoming events'}
          <span>.</span>
        </h1>
        <p className="meta" aria-live="polite">
          {!archive && pending
            ? 'Searching…'
            : data
              ? data.length +
                ' ' +
                (archive ? 'booking' : 'event') +
                (data.length === 1 ? '' : 's')
              : ''}
        </p>
      </div>
      {!archive && (
        <Filters
          values={values}
          categories={categories}
          change={setValues}
          error={error}
        />
      )}
      {archive && eventError && (
        <p role="alert">
          Event details are unavailable.{' '}
          <button className="text-action" onClick={refresh}>
            Try again
          </button>
        </p>
      )}
      {failure ? (
        <div role="alert">
          {failure}
          <button className="primary" onClick={refresh}>
            Try again
          </button>
        </div>
      ) : !archive && error ? null : !data ? (
        <div role="status">
          <span className="sr-only">
            {archive ? 'Loading bookings…' : 'Loading events…'}
          </span>
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      ) : !data.length ? (
        <p role="status">
          {archive
            ? 'No bookings yet. Find an event to reserve your first ticket.'
            : query
              ? 'No matching events. Try different filters.'
              : 'No upcoming events. Check back soon for new dates.'}
        </p>
      ) : archive ? (
        <div className="collection">
          {bookings?.map((item) => (
            <IssuedTicket
              key={item.id}
              booking={item}
              event={byId.get(item.eventId)}
              cancel={eventError ? undefined : () => setCancel(item)}
            />
          ))}
        </div>
      ) : (
        list?.map((event) => (
          <EventTicket
            key={event.id}
            event={event}
            disabled={pending}
            book={() => setSelected(event)}
          />
        ))
      )}
      {selected && (
        <Reservation
          initial={selected}
          close={() => setSelected(undefined)}
          archive={() => {
            setSelected(undefined);
            openArchive();
          }}
          latest={async () =>
            (await customer.loadEvents()).find((e) => e.id === selected.id)
          }
          book={(tickets) => customer.mutate({ eventId: selected.id, tickets })}
          refresh={refresh}
        />
      )}
      {cancel && (
        <Cancellation
          booking={cancel}
          name={byId.get(cancel.eventId)?.name ?? cancel.eventId}
          close={() => setCancel(undefined)}
          cancel={() => customer.cancel(cancel)}
          refresh={refresh}
        />
      )}
    </section>
  );
}
