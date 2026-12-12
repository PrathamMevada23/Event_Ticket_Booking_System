import { useEffect, useState } from 'react';
import { EventTicket } from '../../components/EventTicket';
import {
  getEvents,
  ApiError,
  type ProgrammeEvent,
  type Session,
} from '../../lib/api';

type Result = ProgrammeEvent[] | 'loading' | 'failed' | 'denied';

export function Programme({
  session,
  endSession,
}: {
  session: Session;
  endSession: (expired: boolean) => void;
}) {
  const [result, setResult] = useState<Result>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getEvents(session.token, signal)
      .then((events) => {
        if (!signal.aborted) setResult(events);
      })
      .catch((error) => {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) endSession(true);
        else
          setResult(
            error instanceof ApiError && error.status === 403
              ? 'denied'
              : 'failed',
          );
      });
    return () => controller.abort();
  }, [session, endSession, attempt]);

  return (
    <section className="programme">
      <div className="programme-heading flex items-end justify-between">
        <h1 tabIndex={-1}>
          Upcoming events<span>.</span>
        </h1>
        <p className="meta">
          {Array.isArray(result) ? numbersLabel(result.length) : 'Programme'}
        </p>
      </div>
      {result === 'loading' ? (
        <div role="status">
          <span className="sr-only">Loading events…</span>
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      ) : result === 'denied' ? (
        <p role="alert">
          This account cannot access events. Sign out to switch accounts.
        </p>
      ) : result === 'failed' ? (
        <div role="alert">
          We couldn’t load events. Check your connection.
          <button
            className="primary"
            onClick={() => {
              setResult('loading');
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : result.length === 0 ? (
        <p role="status">No upcoming events. Check back soon for new dates.</p>
      ) : (
        result.map((event) => <EventTicket key={event.id} event={event} />)
      )}
    </section>
  );
}
function numbersLabel(count: number) {
  return count + ' ' + (count === 1 ? 'event' : 'events');
}
