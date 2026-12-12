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
  const eventsVersion = useRef(0);
  const historyVersion = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, [userId]);

  // Old responses (including 401s) must never affect a subsequent session.
  const run = useCallback(
    async <T>(task: (signal: AbortSignal) => Promise<T>) => {
      const { signal } = lifetime.current;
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

  const loadEvents = useCallback(async () => {
    const version = ++eventsVersion.current;
    setEventError('');
    try {
      const fresh = await run((signal) => getEvents(userId, signal));
      if (eventsVersion.current === version) setEvents(fresh);
      return fresh;
    } catch (error) {
      if (eventsVersion.current === version)
        setEventError(
          error instanceof ApiError && error.status === 403
            ? 'Access denied. Sign out to switch accounts.'
            : 'Couldn’t load events. Check your connection.',
        );
      throw error;
    }
  }, [run, userId]);

  const loadHistory = useCallback(async () => {
    const version = ++historyVersion.current;
    setHistoryError('');
    try {
      const fresh = await run((signal) => getBookings(userId, signal));
      if (historyVersion.current === version) setBookings(fresh);
    } catch {
      if (historyVersion.current === version)
        setHistoryError('Couldn’t refresh My Bookings. Check your connection.');
    }
  }, [run, userId]);

  function refresh() {
    void loadEvents().catch(() => {});
    void loadHistory();
  }
  useEffect(() => {
    void loadEvents().catch(() => {});
    if (archive) void loadHistory();
  }, [loadEvents, archive, loadHistory]);

  const search = useCallback(
    (query: string, abort: AbortSignal) =>
      run((signal) =>
        getEvents(userId, AbortSignal.any([signal, abort]), query),
      ),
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
