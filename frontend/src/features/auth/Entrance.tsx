import { useState, useRef, type FormEvent } from 'react';
import { authenticate, ApiError, type Session } from '../../lib/api';

function Poster() {
  return (
    <div className="poster" aria-hidden="true">
      <div className="poster-title">
        Good things
        <br />
        happen live.
      </div>
      <svg
        viewBox="0 0 500 260"
        preserveAspectRatio="xMidYMax meet"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
      >
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            transform={`translate(${i * 16} 0)`}
            d="M-16 260 V158 a130 130 0 0 1 260 0 V260"
          />
        ))}
      </svg>
      <div className="poster-stub meta flex justify-between items-center">
        <span>Admit one</span>
        <span className="bars" />
      </div>
    </div>
  );
}

type Props = {
  register: boolean;
  notice: string;
  switchPage: () => void;
  onSuccess: (session: Session | null) => void;
};

export function Entrance({ register, notice, switchPage, onSuccess }: Props) {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState('');
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const action = register ? 'Create account' : 'Sign in';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || !email.current || !password.current) return;
    const address = email.current.value.trim();
    const secret = password.current.value;
    if (!address || !email.current.validity.valid) {
      setError('Enter a valid email address.');
      setInvalid('email');
      email.current.focus();
      return;
    }
    if (secret.length < 8 || secret.length > 128) {
      setError('Use 8 to 128 characters for your password.');
      setInvalid('password');
      password.current.focus();
      return;
    }
    setInvalid('');
    setError('');
    setPending(true);
    try {
      onSuccess(await authenticate(register, address, secret));
    } catch (reason) {
      const status = reason instanceof ApiError ? reason.status : 0;
      if (reason instanceof ApiError && status === 429) {
        setError(
          reason.retryAfter
            ? `Too many attempts. Try again in ${reason.retryAfter} seconds.`
            : 'Too many attempts. Try again later.',
        );
      } else if (status === 401)
        setError('Incorrect email or password. Try again.');
      else if (status === 409)
        setError('This email is already registered. Sign in instead.');
      else if (status === 400)
        setError('Check your email address and password.');
      else
        setError(
          register
            ? 'We couldn’t confirm account creation. Try signing in first.'
            : 'Couldn’t sign in. Check your connection and try again.',
        );
      setPending(false);
    }
  }

  return (
    <div className="entrance">
      <Poster />
      <form noValidate onSubmit={submit}>
        <h2 tabIndex={-1}>{action}</h2>
        <p className="intro">
          {register
            ? 'Join Counterfoil to book your first event.'
            : 'Explore upcoming events and book tickets.'}
        </p>
        {notice && !error && <p role="status">{notice}</p>}
        <label htmlFor="email">Email address</label>
        <input
          id="email"
          type="email"
          ref={email}
          required
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={invalid === 'email'}
          aria-describedby={invalid === 'email' ? 'failure' : undefined}
        />
        <label htmlFor="password">Password</label>
        <div className="password">
          <input
            id="password"
            ref={password}
            required
            type={visible ? 'text' : 'password'}
            autoComplete={register ? 'new-password' : 'current-password'}
            aria-invalid={invalid === 'password'}
            aria-describedby={
              invalid === 'password' ? 'failure' : register ? 'hint' : undefined
            }
          />
          <button
            className="text-action"
            type="button"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? 'Hide' : 'Show'}
          </button>
        </div>
        {register && <small id="hint">Use 8 to 128 characters.</small>}
        {error && (
          <p role="alert" id="failure">
            {error}
          </p>
        )}
        <button
          className="primary flex justify-between items-center"
          disabled={pending}
        >
          {pending ? 'Please wait…' : action}
          <span aria-hidden="true">→</span>
        </button>
        <p className="switch">
          {register ? 'Already registered?' : 'New to Counterfoil?'}{' '}
          <a
            href={register ? '/login' : '/register'}
            onClick={(e) => {
              e.preventDefault();
              if (!pending) switchPage();
            }}
            aria-disabled={pending}
          >
            {register ? 'Sign in' : 'Create account'}
          </a>
        </p>
      </form>
    </div>
  );
}
