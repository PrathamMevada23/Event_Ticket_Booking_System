import { useEffect, useRef, type MouseEvent } from 'react';
import { BoxOffice } from './features/admin/BoxOffice';
import { Entrance } from './features/auth/Entrance';
import { Programme } from './features/events/Programme';
import { useSession } from './features/auth/useSession';

export function App() {
  const {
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
  } = useSession();
  const main = useRef<HTMLElement>(null);
  const previousPage = useRef(page);
  useEffect(() => {
    if (previousPage.current !== page) {
      main.current?.querySelector<HTMLElement>('[tabindex="-1"]')?.focus();
      previousPage.current = page;
    }
  }, [page]);
  const restoring =
    phase === 'checking' && ['/admin', '/events', '/bookings'].includes(page);
  const admin = session?.role === 'admin';
  const archive = page === '/bookings';
  const brandPath = session ? '/events' : '/login';
  function follow(e: MouseEvent<HTMLAnchorElement>, path: string) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    e.preventDefault();
    navigate(path);
  }
  function link(path: string, label: string) {
    return (
      <a
        href={path}
        aria-current={page === path ? 'page' : undefined}
        onClick={(e) => follow(e, path)}
      >
        {label}
      </a>
    );
  }
  return (
    <div className="frame">
      <header className="mast flex items-center justify-between">
        <a
          className="brand flex items-center"
          href={brandPath}
          onClick={(e) => follow(e, brandPath)}
        >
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
        </a>
        {session ? (
          <>
            <nav aria-label={admin ? 'Administrator' : 'Customer'}>
              {link('/events', 'Events')}
              {link('/bookings', 'My Bookings')}
              {admin && link('/admin', 'Box Office')}
            </nav>
            <button className="text-action" onClick={signOut}>
              Sign out <span aria-hidden="true">↗</span>
            </button>
          </>
        ) : restoring ? (
          <div aria-hidden="true" className="nav-space" />
        ) : (
          <span className="meta">The box office</span>
        )}
      </header>
      <main ref={main} aria-busy={phase === 'checking'}>
        {admin && page === '/admin' ? (
          <BoxOffice
            userId={session.userId}
            key={session.userId}
            endSession={endSession}
          />
        ) : session ? (
          <Programme
            key={session.userId}
            archive={archive}
            openArchive={() => navigate('/bookings')}
            session={session}
            endSession={endSession}
          />
        ) : (
          <>
            <h1 className="sr-only">Event Ticket Booking System</h1>
            {restoring ? (
              <div className="programme session-wait" role="status">
                <span className="meta">Checking your session…</span>
                <div className="skeleton" aria-hidden="true" />
                <div className="skeleton" aria-hidden="true" />
              </div>
            ) : phase === 'checking' || phase === 'leaving' ? (
              <p className="meta text-center" role="status">
                {phase === 'checking'
                  ? 'Checking your session…'
                  : 'Signing out…'}
              </p>
            ) : phase !== 'ready' ? (
              <div className="text-center">
                <p role="alert">
                  {phase === 'offline'
                    ? 'Couldn’t check your session. Check your connection.'
                    : 'Couldn’t confirm sign out. This browser may still be signed in.'}
                </p>
                <button className="primary" onClick={retry}>
                  Try again
                </button>
              </div>
            ) : (
              <Entrance
                key={page}
                register={page === '/register'}
                notice={notice}
                switchPage={switchPage}
                onSuccess={signedIn}
              />
            )}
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
