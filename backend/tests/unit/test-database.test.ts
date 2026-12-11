import { expect, test } from 'vitest';
import { getTestDatabaseConfig } from '../helpers/test-database.js';

const testUrl =
  'postgresql://event_booking_test:test%40local@127.0.0.1:5433/event_booking_test';

test('maps a dedicated loopback test URL to explicit connection options', () => {
  expect(getTestDatabaseConfig({ TEST_DATABASE_URL: testUrl })).toEqual({
    host: '127.0.0.1',
    port: 5433,
    user: 'event_booking_test',
    password: 'test@local',
    database: 'event_booking_test',
    ssl: false,
    application_name: 'event-booking-integration-tests',
    connectionTimeoutMillis: 3000,
    query_timeout: 3000,
  });
});

test('does not fall back to DATABASE_URL', () => {
  expect(() => getTestDatabaseConfig({ DATABASE_URL: testUrl })).toThrow(
    /TEST_DATABASE_URL/,
  );
});

test.each([
  'postgresql://event_booking_test:local@host.neon.tech:5433/event_booking_test',
  'postgresql://event_booking_test:local@localhost:5433/event_booking_test',
  'postgresql://event_booking_test:local@127.0.0.1:5433/event_booking',
  'postgresql://event_booking_dev:local@127.0.0.1:5433/event_booking_test',
  'postgresql://event_booking_test@127.0.0.1:5433/event_booking_test',
  'postgresql://event_booking_test:local@127.0.0.1/event_booking_test',
  'postgresql://event_booking_test:local@127.0.0.1:0/event_booking_test',
  testUrl + '?host=remote',
  testUrl + '#fragment',
  testUrl.replace('test%40local', '%ZZ'),
  'https://event_booking_test:local@127.0.0.1:5433/event_booking_test',
  'invalid-url',
])('rejects unsafe test configuration %s', (value) => {
  expect(() => getTestDatabaseConfig({ TEST_DATABASE_URL: value })).toThrow(
    /TEST_DATABASE_URL/,
  );
});
