import { Client } from 'pg';
import { expect, test } from 'vitest';
import { getTestDatabaseConfig } from '../helpers/test-database.js';

test('connects to the dedicated PostgreSQL test database and role', async () => {
  const client = new Client(getTestDatabaseConfig(process.env));

  try {
    await client.connect();
    const result = await client.query(
      'SELECT current_database() AS database, current_user AS role',
    );
    expect(result.rows).toEqual([
      { database: 'event_booking_test', role: 'event_booking_test' },
    ]);
  } finally {
    await client.end();
  }
});
