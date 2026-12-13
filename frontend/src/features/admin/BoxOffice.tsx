import { useRevalidation } from '../../lib/useRevalidation';
import { useState, useCallback } from 'react';
import {
  maximum,
  getEvents,
  ApiError,
  type ProgrammeEvent,
} from '../../lib/api';
import { price, when } from '../../lib/format';
import { theme } from '../../components/Artwork';
import { TicketRoll, Counts } from './TicketRoll';
import { AdminDialog, type Action } from './AdminDialog';
import './ledger.css';

type Props = { userId: string; endSession: (expired: boolean) => void };
export function BoxOffice({ userId, endSession }: Props) {
  const [events, setEvents] = useState<ProgrammeEvent[]>();
  const [error, setError] = useState('');
  const [action, setAction] = useState<Action>();
  const [feedback, setFeedback] = useState('');
  const read = useCallback(
    async (signal: AbortSignal) => {
      try {
        const items = await getEvents(userId, signal);
        signal.throwIfAborted();
        setEvents(items);
        setError('');
      } catch (reason) {
        if (!signal.aborted) {
          const status = reason instanceof ApiError ? reason.status : 0;
          if (status === 401) endSession(true);
          else {
            if (status === 403) setEvents(undefined);
            setError(
              status === 403
                ? 'Access denied. Sign out and use an administrator account.'
                : 'Couldn’t load inventory. Check your connection and try again.',
            );
          }
        }
        throw reason;
      }
    },
    [userId, endSession],
  );
  const revalidate = useRevalidation(read);
  function refresh() {
    setAction(undefined);
    setFeedback('');
    void revalidate().catch(() => {});
  }
  function finish(id: string, result: ProgrammeEvent | null, message: string) {
    setEvents((current) => {
      const next = (current ?? []).filter((item) => item.id !== id);
      if (result && Date.parse(result.startsAt) > Date.now()) next.push(result);
      return next.sort(
        (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
      );
    });
    void revalidate().catch(() => {});
    setFeedback(message);
    setAction(undefined);
  }
  function open(next: Action) {
    setFeedback('');
    setAction(next);
  }
  return (
    <section className="programme office">
      <div className="office-heading">
        <h1 tabIndex={-1}>
          Inventory ledger<span>.</span>
        </h1>
        {events && (
          <button className="primary" onClick={() => open({ kind: 'create' })}>
            + New event
          </button>
        )}
      </div>
      {error && (
        <div role="alert">
          {error}{' '}
          <button
            className="text-action"
            onClick={() => void revalidate().catch(() => {})}
          >
            Try again
          </button>
        </div>
      )}
      {error && !events ? null : !events ? (
        <div role="status" className="ledger-wait">
          <span className="meta">Loading inventory…</span>
          <div className="skeleton" aria-hidden="true" />
          <div className="skeleton" aria-hidden="true" />
        </div>
      ) : (
        <>
          <div className="ledger-key meta">
            <span>
              Upcoming events / {String(events.length).padStart(2, '0')}
            </span>
            <span className="ink-key">Available</span>
            <span className="paper-key">Reserved</span>
          </div>
          {feedback && (
            <div role="status" className="office-note">
              {feedback}
            </div>
          )}
          {!events.length && (
            <p className="empty-programme" role="status">
              No upcoming events. Create an event to start the ledger.
            </p>
          )}
          {events.map((event) => (
            <article
              key={event.id}
              aria-label={event.name}
              className={'entry ' + theme(event.category)}
            >
              <div className="entry-info">
                <div className="meta">
                  {event.eventCode} / {event.category}
                </div>
                <h2>{event.name}</h2>
                <p>
                  {event.venue}
                  <time dateTime={event.startsAt}>{when(event.startsAt)}</time>
                </p>
                <strong>
                  {event.ticketPriceMinor
                    ? price(event.ticketPriceMinor)
                    : 'Free'}
                </strong>
              </div>
              <div className="stock">
                <TicketRoll {...event} />
                <Counts {...event} />
              </div>
              <div className="entry-actions">
                <button
                  className="primary"
                  disabled={event.capacity === maximum}
                  onClick={() => open({ kind: 'add', event })}
                >
                  {event.capacity === maximum ? 'Limit reached' : '+ Add seats'}
                </button>
                <button
                  className="text-action"
                  onClick={() => open({ kind: 'edit', event })}
                >
                  Edit event
                </button>
                <button
                  className="text-action danger"
                  onClick={() => open({ kind: 'delete', event })}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </>
      )}
      {action && (
        <AdminDialog
          action={action}
          userId={userId}
          close={() => setAction(undefined)}
          expired={() => endSession(true)}
          refresh={refresh}
          finish={finish}
        />
      )}
    </section>
  );
}
