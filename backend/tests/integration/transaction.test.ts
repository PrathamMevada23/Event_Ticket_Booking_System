import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createDatabasePool } from '../../src/database/pool.js';
import { withTransaction } from '../../src/database/transaction.js';
import { getTestDatabaseConfig } from '../helpers/test-database.js';

const schema = `transaction_test_${randomUUID().replaceAll('-', '')}`;
const pool = createDatabasePool({
  ...getTestDatabaseConfig(process.env),
  max: 1,
});

beforeAll(async () => {
  await pool.query(`CREATE SCHEMA "${schema}"`);
});

afterAll(async () => {
  try {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await pool.end();
  }
});

test('commits and returns the result, then releases the sole pool client', async () => {
  const result = await withTransaction(pool, async (client) => {
    await client.query(`CREATE TABLE "${schema}".committed (value integer)`);
    return 'committed';
  });

  expect(result).toBe('committed');
  const check = await pool.query(`SELECT * FROM "${schema}".committed`);
  expect(check.rows).toEqual([]);
});

test('rolls back changes and releases the sole pool client when work throws', async () => {
  const failure = new Error('work failed');

  await expect(
    withTransaction(pool, async (client) => {
      await client.query(
        `CREATE TABLE "${schema}".rolled_back (value integer)`,
      );
      throw failure;
    }),
  ).rejects.toBe(failure);

  const check = await pool.query('SELECT to_regclass($1) AS relation', [
    `${schema}.rolled_back`,
  ]);
  expect(check.rows).toEqual([{ relation: null }]);
});

test('reports failure if PostgreSQL rolls back an aborted transaction at commit', async () => {
  await expect(
    withTransaction(pool, async (client) => {
      await expect(client.query('SELECT 1 / 0')).rejects.toMatchObject({
        code: '22012',
      });
    }),
  ).rejects.toThrow(/did not commit/);

  expect((await pool.query('SELECT 1 AS value')).rows).toEqual([{ value: 1 }]);
});
