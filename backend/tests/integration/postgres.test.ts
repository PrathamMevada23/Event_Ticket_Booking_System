import { Client } from 'pg';
import { expect, test } from 'vitest';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

test('connects to the dedicated PostgreSQL test database and role', async () => {
  const client = new Client(getIntegrationDatabaseConfig());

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

test('automatically migrates an isolated schema for this integration run', async () => {
  const client = new Client(getIntegrationDatabaseConfig());

  try {
    await client.connect();
    const schema = await client.query('SELECT current_schema() AS name');
    expect(schema.rows).toEqual([
      { name: expect.stringMatching(/^integration_[a-f0-9]{32}$/) },
    ]);

    const history = await client.query(
      'SELECT filename FROM schema_migrations ORDER BY version',
    );
    expect(history.rows).toEqual(
      expect.arrayContaining([
        { filename: '001_create_users.sql' },
        { filename: '002_complete_users.sql' },
        { filename: '003_create_events.sql' },
        { filename: '004_create_bookings.sql' },
      ]),
    );
  } finally {
    await client.end();
  }
});
