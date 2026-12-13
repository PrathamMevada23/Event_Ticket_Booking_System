import { useRevalidation } from '../../lib/useRevalidation';
import { useState, useEffect, useCallback } from 'react';
import { EventTicket } from '../../components/EventTicket';
import { Archive } from '../bookings/Archive';
import { Reservation } from '../bookings/Reservation';
import { Cancellation } from '../bookings/Cancellation';
import {
  ApiError,
  type Booking,
  type ProgrammeEvent,
  type Session,
} from '../../lib/api';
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
  const customer = useCustomer(session.userId, endSession, archive);
  const { events, bookings, search, eventError, historyError } = customer;
  const [values, setValues] = useState(initialFilters);
  const { query, url, error } = searchParams(values);
  const [result, setResult] = useState<{
    query: string;
    items: ProgrammeEvent[];
  }>();
  const [failedQuery, setFailedQuery] = useState('');
  const [selected, setSelected] = useState<ProgrammeEvent>();
  const [cancel, setCancel] = useState<Booking>();
  const [, tick] = useState(0);
  const searching = !archive && !error && Boolean(query);
  const searchError = searching && failedQuery === query;
  const pending = searching && result?.query !== query && !searchError;
  const matches = result && result.query === query ? result.items : undefined;

  useEffect(() => {
    if (!archive && !error)
      history.replaceState(null, '', '/events' + (url ? '?' + url : ''));
  }, [archive, error, url]);

  const readSearch = useCallback(
    async (signal: AbortSignal) => {
      if (!query) return;
      try {
        const items = await search(query, signal);
        signal.throwIfAborted();
        setResult({ query, items });
        setFailedQuery('');
      } catch (reason) {
        if (!signal.aborted) {
          if (reason instanceof ApiError && reason.status === 403)
            setResult(undefined);
          setFailedQuery(query);
        }
        throw reason;
      }
    },
    [query, search],
  );
  const refreshSearch = useRevalidation(readSearch, {
    enabled: searching,
    initialDelay: 250,
  });
  function refresh() {
    customer.refresh();
    if (searching) void refreshSearch().catch(() => {});
  }

  const list = query ? matches : events;
  const data = archive ? bookings : list;
  const byId = new Map(events?.map((event) => [event.id, event]));
  // Keep the selected spelling stable when the programme refreshes.
  const labels = new Map<string, string>();
  for (const label of [
    values.category,
    ...(events ?? []).map((e) => e.category),
  ]) {
    const key = label.toLowerCase();
    if (label && !labels.has(key)) labels.set(key, label);
  }
  const categories = [...labels.values()].sort();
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
      {failure && (
        <div role="alert">
          {failure}
          <button className="primary" onClick={refresh}>
            Try again
          </button>
        </div>
      )}
      {failure && !data ? null : !archive && error ? null : !data ? (
        <div role="status">
          <span className="sr-only">
            {archive ? 'Loading bookings…' : 'Loading events…'}
          </span>
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      ) : !data.length ? (
        <p className="empty-programme" role="status">
          {archive
            ? 'No bookings yet. Find an event to reserve your first ticket.'
            : query
              ? 'No matching events. Try different filters.'
              : 'No upcoming events. Check back soon for new dates.'}
        </p>
      ) : archive ? (
        <Archive
          bookings={bookings ?? []}
          events={byId}
          cancel={!events && eventError ? undefined : setCancel}
        />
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
          book={(tickets, reviewedPrice) =>
            customer.mutate({ eventId: selected.id, tickets, reviewedPrice })
          }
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
