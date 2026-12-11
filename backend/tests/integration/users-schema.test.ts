import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import {
  afterAll,
  aroundEach,
  beforeAll,
  describe,
  expect,
  test,
} from 'vitest';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const client = new Client(getIntegrationDatabaseConfig());

beforeAll(() => client.connect());
afterAll(() => client.end());

test('users exists as a table', async () => {
  const result = await client.query<{ is_table: boolean }>(`
    SELECT relkind IN ('r', 'p') AS is_table
    FROM pg_catalog.pg_class
    WHERE oid = 'users'::regclass
  `);

  expect(result.rows).toEqual([{ is_table: true }]);
});

test('users has a single-column UUID primary key', async () => {
  const result = await client.query<{ is_uuid: boolean }>(`
    SELECT key_column.atttypid = 'pg_catalog.uuid'::regtype AS is_uuid
    FROM pg_catalog.pg_constraint AS primary_key
    JOIN pg_catalog.pg_attribute AS key_column
      ON key_column.attrelid = primary_key.conrelid
      AND key_column.attnum = ANY (primary_key.conkey)
    WHERE primary_key.conrelid = 'users'::regclass
      AND primary_key.contype = 'p'
  `);

  expect(result.rows).toEqual([{ is_uuid: true }]);
});

test('users.id has a database default', async () => {
  const result = await client.query<{ has_default: boolean }>(`
    SELECT atthasdef AS has_default
    FROM pg_catalog.pg_attribute
    WHERE attrelid = 'users'::regclass AND attname = 'id' AND NOT attisdropped
  `);

  expect(result.rows).toEqual([{ has_default: true }]);
});

test('users.password_hash is required and stored as TEXT', async () => {
  const result = await client.query<{
    is_required: boolean;
    is_text: boolean;
  }>(`
    SELECT attnotnull AS is_required, atttypid = 'pg_catalog.text'::regtype AS is_text
    FROM pg_catalog.pg_attribute
    WHERE attrelid = 'users'::regclass
      AND attname = 'password_hash'
      AND NOT attisdropped
  `);

  expect(result.rows).toEqual([{ is_required: true, is_text: true }]);
});

test('users.created_at is TIMESTAMPTZ with a database default', async () => {
  const result = await client.query<{
    is_timestamptz: boolean;
    has_default: boolean;
  }>(`
    SELECT
      atttypid = 'pg_catalog.timestamptz'::regtype AS is_timestamptz,
      atthasdef AS has_default
    FROM pg_catalog.pg_attribute
    WHERE attrelid = 'users'::regclass
      AND attname = 'created_at'
      AND NOT attisdropped
  `);

  expect(result.rows).toEqual([{ is_timestamptz: true, has_default: true }]);
});

describe('users inserts', () => {
  const passwordHash = 'password-hash-fixture';
  const testEmail = () => `users-schema-${randomUUID()}@example.test`;

  // Use one connection so even rejected inserts are rolled back before the next test.
  aroundEach(async (runTest) => {
    await client.query('BEGIN');
    try {
      await runTest();
    } finally {
      await client.query('ROLLBACK');
    }
  });

  test('generates a distinct UUID for each row when id is omitted', async () => {
    const result = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $3), ($2, $3)
       RETURNING id`,
      [testEmail(), testEmail(), passwordHash],
    );

    expect(result.rows).toEqual([
      { id: expect.any(String) },
      { id: expect.any(String) },
    ]);
    expect(new Set(result.rows.map(({ id }) => id)).size).toBe(2);
  });

  test('rejects a null email', async () => {
    await expect(
      client.query('INSERT INTO users (email, password_hash) VALUES ($1, $2)', [
        null,
        passwordHash,
      ]),
    ).rejects.toMatchObject({ code: '23502', column: 'email' });
  });

  test('stores email in lowercase', async () => {
    const email = testEmail();
    const result = await client.query<{ email: string }>(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING email',
      [email.toUpperCase(), passwordHash],
    );

    expect(result.rows).toEqual([{ email }]);
  });

  test('rejects a second email that differs only in case', async () => {
    const email = testEmail();
    const insert = 'INSERT INTO users (email, password_hash) VALUES ($1, $2)';
    await client.query(insert, [email, passwordHash]);

    await expect(
      client.query(insert, [email.toUpperCase(), passwordHash]),
    ).rejects.toMatchObject({ code: '23505' });
  });

  test.each(['customer', 'admin'])('accepts the %s role', async (role) => {
    const result = await client.query<{ role: string }>(
      'INSERT INTO users (role, email, password_hash) VALUES ($1, $2, $3) RETURNING role',
      [role, testEmail(), passwordHash],
    );

    expect(result.rows).toEqual([{ role }]);
  });

  test('rejects a role outside customer and admin', async () => {
    await expect(
      client.query(
        'INSERT INTO users (role, email, password_hash) VALUES ($1, $2, $3)',
        ['manager', testEmail(), passwordHash],
      ),
    ).rejects.toMatchObject({ code: expect.stringMatching(/^(23514|22P02)$/) });
  });

  test('rejects a null role', async () => {
    await expect(
      client.query(
        'INSERT INTO users (role, email, password_hash) VALUES ($1, $2, $3)',
        [null, testEmail(), passwordHash],
      ),
    ).rejects.toMatchObject({ code: expect.stringMatching(/^(23502|23514)$/) });
  });

  test('defaults a new user to the customer role', async () => {
    const result = await client.query<{ role: string }>(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING role',
      [testEmail(), passwordHash],
    );

    expect(result.rows).toEqual([{ role: 'customer' }]);
  });

  test('sets created_at to the current time when omitted', async () => {
    // Allow TIMESTAMPTZ columns that round to whole seconds.
    const result = await client.query<{ is_current: boolean }>(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       RETURNING created_at BETWEEN
         transaction_timestamp() - INTERVAL '1 second'
         AND clock_timestamp() + INTERVAL '1 second' AS is_current`,
      [testEmail(), passwordHash],
    );

    expect(result.rows).toEqual([{ is_current: true }]);
  });
});
