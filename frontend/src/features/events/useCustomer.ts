import { useRevalidation } from '../../lib/useRevalidation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  changeBooking,
  getEvents,
  getBookings,
  type Operation,
  type Booking,
  type ProgrammeEvent,
} from '../../lib/api';

export function useCustomer(
  userId: string,
  endSession: (expired: boolean) => void,
  archive: boolean,
) {
  const [events, setEvents] = useState<ProgrammeEvent[]>();
  const [bookings, setBookings] = useState<Booking[]>();
  const [eventError, setEventError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const lifetime = useRef(new AbortController());

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, [userId]);

  // Old responses (including 401s) must never affect a subsequent session.
  const run = useCallback(
    async <T>(
      task: (signal: AbortSignal) => Promise<T>,
      abort?: AbortSignal,
    ) => {
      const lifetimeSignal = lifetime.current.signal;
      const signal = abort
        ? AbortSignal.any([lifetimeSignal, abort])
        : lifetimeSignal;
      signal.throwIfAborted();
      try {
        const data = await task(signal);
        signal.throwIfAborted();
        return data;
      } catch (error) {
        if (
          !signal.aborted &&
          error instanceof ApiError &&
          error.status === 401
        )
          endSession(true);
        throw error;
      }
    },
    [endSession],
  );

  const readEvents = useCallback(
    async (abort: AbortSignal) => {
      try {
        const fresh = await run((signal) => getEvents(userId, signal), abort);
        abort.throwIfAborted();
        setEvents(fresh);
        setEventError('');
        return fresh;
      } catch (error) {
        if (!abort.aborted) {
          const denied = error instanceof ApiError && error.status === 403;
          if (denied) setEvents(undefined);
          setEventError(
            denied
              ? 'Access denied. Sign out to switch accounts.'
              : 'Couldn’t load events. Check your connection.',
          );
        }
        throw error;
      }
    },
    [run, userId],
  );

  const readHistory = useCallback(
    async (abort: AbortSignal) => {
      try {
        const fresh = await run((signal) => getBookings(userId, signal), abort);
        abort.throwIfAborted();
        setBookings(fresh);
        setHistoryError('');
      } catch (error) {
        if (!abort.aborted) {
          if (error instanceof ApiError && error.status === 403)
            setBookings(undefined);
          setHistoryError(
            'Couldn’t refresh My Bookings. Check your connection.',
          );
        }
        throw error;
      }
    },
    [run, userId],
  );

  const loadEvents = useRevalidation(readEvents);
  const loadHistory = useRevalidation(readHistory, { enabled: archive });
  function refresh() {
    void loadEvents().catch(() => {});
    void loadHistory().catch(() => {});
  }

  const search = useCallback(
    (query: string, abort: AbortSignal) =>
      run((signal) => getEvents(userId, signal, query), abort),
    [run, userId],
  );
  function mutate(operation: Operation) {
    return run((signal) => changeBooking(userId, signal, operation));
  }
  async function cancel(booking: Booking) {
    const updated = await mutate({ bookingId: booking.id });
    setBookings((current) =>
      current?.map((item) => (item.id === updated.id ? updated : item)),
    );
  }
  return {
    events,
    bookings,
    eventError,
    historyError,
    refresh,
    loadEvents,
    search,
    mutate,
    cancel,
  };
}
