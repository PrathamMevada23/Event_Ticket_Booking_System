import type { ClientConfig } from 'pg';

const TEST_DATABASE_NAME = 'event_booking_test';
const TEST_DATABASE_HOST = '127.0.0.1';
const TIMEOUT_MS = 3000;
const INVALID_URL =
  'TEST_DATABASE_URL must target the dedicated event_booking_test role and database on 127.0.0.1 with an explicit port and password';

export function getTestDatabaseConfig(env: NodeJS.ProcessEnv): ClientConfig {
  const raw = env.TEST_DATABASE_URL;
  if (!raw) {
    throw new Error(
      'TEST_DATABASE_URL is required for PostgreSQL integration tests',
    );
  }

  const url = URL.parse(raw);
  if (
    !url ||
    (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') ||
    url.hostname !== TEST_DATABASE_HOST ||
    url.username !== TEST_DATABASE_NAME ||
    url.pathname !== `/${TEST_DATABASE_NAME}` ||
    !url.port ||
    Number(url.port) === 0 ||
    !url.password ||
    raw.includes('?') ||
    raw.includes('#')
  ) {
    throw new Error(INVALID_URL);
  }

  let password: string;
  try {
    password = decodeURIComponent(url.password);
  } catch {
    throw new Error(INVALID_URL);
  }

  // Pass validated fields so pg never interprets the raw URL or its options.
  return {
    host: TEST_DATABASE_HOST,
    port: Number(url.port),
    user: TEST_DATABASE_NAME,
    password,
    database: TEST_DATABASE_NAME,
    ssl: false,
    application_name: 'event-booking-integration-tests',
    connectionTimeoutMillis: TIMEOUT_MS,
    query_timeout: TIMEOUT_MS,
  };
}
