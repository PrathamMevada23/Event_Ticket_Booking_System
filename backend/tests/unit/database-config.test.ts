import { expect, test } from 'vitest';
import { getDevelopmentDatabaseConfig } from '../../src/config/database.js';

test('configures the development pool from DATABASE_URL', () => {
  const connectionString =
    'postgresql://dev:local@127.0.0.1:5432/event_booking';

  expect(
    getDevelopmentDatabaseConfig({ DATABASE_URL: connectionString }),
  ).toEqual({ connectionString });
});

test('requires a development URL even when TEST_DATABASE_URL is set', () => {
  expect(() =>
    getDevelopmentDatabaseConfig({
      TEST_DATABASE_URL:
        'postgresql://test:local@127.0.0.1:5433/event_booking_test',
    }),
  ).toThrow(/DATABASE_URL is required/);
});

test.each([
  'https://127.0.0.1/event_booking',
  'postgresql://127.0.0.1',
  'postgresql://127.0.0.1/%65vent_booking_test',
  'not a URL',
])('rejects an invalid or test development URL %s', (DATABASE_URL) => {
  expect(() => getDevelopmentDatabaseConfig({ DATABASE_URL })).toThrow(
    /DATABASE_URL/,
  );
});
