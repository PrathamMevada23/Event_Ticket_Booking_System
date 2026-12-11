import { Client } from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { getTestDatabaseConfig } from '../helpers/test-database.js';

const client = new Client(getTestDatabaseConfig(process.env));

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
