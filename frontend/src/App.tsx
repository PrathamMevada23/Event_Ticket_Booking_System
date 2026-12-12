import { useCallback, useEffect, useState, useRef } from 'react';
import { BoxOffice } from './features/admin/BoxOffice';
import { Entrance } from './features/auth/Entrance';
import { Programme } from './features/events/Programme';
import type { Session } from './lib/api';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(location.pathname);
  const main = useRef<HTMLElement>(null);
  const previousPage = useRef(page);
  useEffect(() => {
    if (previousPage.current !== page) {
      main.current?.querySelector<HTMLElement>('[tabindex="-1"]')?.focus();
      previousPage.current = page;
    }
  }, [page]);
  const navigate = useCallback((path: string) => {
    history.replaceState(
      null,
      '',
      path +
        (path === '/events' && location.pathname === '/events'
          ? location.search
          : ''),
    );
    setPage(path);
  }, []);
  const endSession = useCallback(
    (expired: boolean) => {
      setSession(null);
      setNotice(expired ? 'Session expired. Please sign in again.' : '');
      navigate('/login');
    },
    [navigate],
  );
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(
      () => endSession(true),
      session.expires - Date.now(),
    );
    return () => clearTimeout(timer);
  }, [session, endSession]);

  const admin = session?.role === 'admin';
  const archive = page === '/bookings';
  function link(path: string, label: string) {
    return (
      <a
        href={path}
        aria-current={page === path ? 'page' : undefined}
        onClick={(e) => {
          e.preventDefault();
          navigate(path);
        }}
      >
        {label}
      </a>
    );
  }
  return (
    <div className="frame">
      <header className="mast flex items-center justify-between">
        <div className="brand flex items-center">
          <svg
            aria-hidden="true"
            width="38"
            height="30"
            viewBox="0 0 38 30"
            fill="currentColor"
          >
            <path d="M0 1h24v28H0v-9a5 5 0 0 0 0-10zm27 0h11v9a5 5 0 0 0 0 10v9H27z" />
          </svg>
          COUNTERFOIL
        </div>
        {session ? (
          <>
            <nav aria-label={admin ? 'Administrator' : 'Customer'}>
              {link('/events', 'Events')}
              {link('/bookings', 'My Bookings')}
              {admin && link('/admin', 'Box Office')}
            </nav>
            <button className="text-action" onClick={() => endSession(false)}>
              Sign out <span aria-hidden="true">↗</span>
            </button>
          </>
        ) : (
          <span className="meta">The box office</span>
        )}
      </header>
      <main ref={main}>
        {admin && page === '/admin' ? (
          <BoxOffice token={session.token} endSession={endSession} />
        ) : session ? (
          <Programme
            archive={archive}
            openArchive={() => navigate('/bookings')}
            session={session}
            endSession={endSession}
          />
        ) : (
          <>
            <h1 className="sr-only">Event Ticket Booking System</h1>
            <Entrance
              key={page}
              register={page === '/register'}
              notice={notice}
              switchPage={() => {
                setNotice('');
                navigate(page === '/register' ? '/login' : '/register');
              }}
              onSuccess={(result) => {
                setNotice(
                  result ? '' : 'Account created. Sign in to continue.',
                );
                setSession(result);
                navigate(
                  result?.role === 'admin'
                    ? '/admin'
                    : result
                      ? '/events'
                      : '/login',
                );
              }}
            />
          </>
        )}
      </main>
      <footer className="meta flex justify-between">
        <span>Counterfoil</span>
        <span>Event Ticket Booking System</span>
      </footer>
    </div>
  );
}
