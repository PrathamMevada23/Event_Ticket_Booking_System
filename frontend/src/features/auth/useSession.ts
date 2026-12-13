import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ApiError, logout, restore, type Session } from '../../lib/api';

type Phase = 'checking' | 'ready' | 'offline' | 'leaving' | 'logoutFailed';

function home(session: Session) {
  return session.role === 'admin' ? '/admin' : '/events';
}
function restoredPath(session: Session) {
  const path = location.pathname;
  if (path === '/events' || path === '/bookings') return path;
  return home(session);
}

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>('checking');
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(location.pathname);
  const navigate = useCallback((path: string) => {
    const query =
      path === '/events' && location.pathname === '/events'
        ? location.search
        : '';
    history.replaceState(null, '', path + query);
    setPage(path);
  }, []);
  const clear = useCallback(
    (message: string) => {
      setSession(null);
      setNotice(message);
      navigate('/login');
    },
    [navigate],
  );
  const endSession = useCallback(
    (expired: boolean) => {
      clear(expired ? 'Session expired. Please sign in again.' : '');
    },
    [clear],
  );

  useEffect(() => {
    if (phase !== 'checking') return;
    const controller = new AbortController();
    const { signal } = controller;
    async function check() {
      let result: Session | null = null;
      try {
        result = await restore(signal);
      } catch (error) {
        if (signal.aborted) return;
        if (!(error instanceof ApiError && error.status === 401)) {
          setPhase('offline');
          return;
        }
      }
      if (signal.aborted) return;
      setSession(result);
      navigate(
        result
          ? restoredPath(result)
          : location.pathname === '/register'
            ? '/register'
            : '/login',
      );
      setPhase('ready');
    }
    void check();
    return () => controller.abort();
  }, [phase, navigate]);

  // Subscribe before private UI is painted. BroadcastChannel does not replay missed changes.
  useLayoutEffect(() => {
    if (!session) return;
    const { userId, role, expires } = session;
    const timer = setTimeout(() => endSession(true), expires - Date.now());
    let pending: AbortController | undefined;
    // Recheck the cookie after another tab may have changed accounts.
    async function revalidate(event: Event) {
      if (event.type === 'visibilitychange' && document.hidden) return;
      pending?.abort();
      pending = new AbortController();
      const { signal } = pending;
      try {
        const current = await restore(signal);
        if (signal.aborted) return;
        if (!current) endSession(true);
        else if (current.userId !== userId || current.role !== role)
          clear(
            'The active account changed. Reload to continue with the current account.',
          );
        else if (current.expires !== expires) setSession(current);
      } catch (error) {
        if (
          !signal.aborted &&
          error instanceof ApiError &&
          error.status === 401
        )
          endSession(true);
      }
    }
    const channel =
      typeof BroadcastChannel === 'function'
        ? new BroadcastChannel('counterfoil-session')
        : null;
    if (channel) channel.onmessage = revalidate;
    document.addEventListener('visibilitychange', revalidate);
    window.addEventListener('pageshow', revalidate);
    return () => {
      clearTimeout(timer);
      pending?.abort();
      channel?.close();
      document.removeEventListener('visibilitychange', revalidate);
      window.removeEventListener('pageshow', revalidate);
    };
  }, [session, endSession, clear]);

  function notify() {
    if (typeof BroadcastChannel !== 'function') return;
    const channel = new BroadcastChannel('counterfoil-session');
    channel.postMessage('changed');
    channel.close();
  }
  async function signOut() {
    endSession(false);
    setPhase('leaving');
    try {
      await logout();
      notify();
      setPhase('ready');
    } catch {
      setPhase('logoutFailed');
    }
  }
  function signedIn(result: Session | null) {
    if (!result) {
      clear(
        'Account created. Automatic sign-in failed. Please sign in to continue.',
      );
      return;
    }
    setNotice('');
    setSession(result);
    navigate(home(result));
    notify();
  }
  function switchPage() {
    setNotice('');
    navigate(page === '/register' ? '/login' : '/register');
  }
  function retry() {
    if (phase === 'logoutFailed') void signOut();
    else setPhase('checking');
  }
  return {
    phase,
    page,
    session,
    notice,
    navigate,
    endSession,
    signOut,
    signedIn,
    switchPage,
    retry,
  };
}
