import { expect, test } from 'vitest';
import { getDevelopmentSeedConfig } from '../../src/database/development-seed.js';

const env = {
  DATABASE_URL: 'postgresql://dev:local@127.0.0.1:5432/event_booking',
  SEED_ADMIN_EMAIL: ' Admin@EXAMPLE.TEST ',
  SEED_ADMIN_PASSWORD: '  seed config fixture  ',
};

test('normalizes the administrator email and preserves password whitespace', () => {
  expect(getDevelopmentSeedConfig(env)).toEqual({
    database: { connectionString: env.DATABASE_URL },
    admin: { email: 'admin@example.test', password: env.SEED_ADMIN_PASSWORD },
  });
});

test.each([undefined, '', 'short'])(
  'requires a valid seed password (%s)',
  (SEED_ADMIN_PASSWORD) => {
    expect(() =>
      getDevelopmentSeedConfig({ ...env, SEED_ADMIN_PASSWORD }),
    ).toThrow(/SEED_ADMIN/);
  },
);

test.each([
  { NODE_ENV: 'production' },
  { DATABASE_URL: 'postgresql://dev:local@db.example.test/event_booking' },
  { DATABASE_URL: env.DATABASE_URL + '?host=db.example.test' },
  { DATABASE_URL: 'postgresql://dev:local@127.0.0.1:5433/event_booking_test' },
])('rejects an unsafe seed target %j', (overrides) => {
  expect(() => getDevelopmentSeedConfig({ ...env, ...overrides })).toThrow(
    /development|loopback/i,
  );
});
