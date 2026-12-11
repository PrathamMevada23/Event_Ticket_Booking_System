import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, expect, test } from 'vitest';
import { runMigrations } from '../../src/database/migrations.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { getTestDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getTestDatabaseConfig(process.env));
let schema: string;
let directory: string;

beforeEach(async () => {
  schema = `migration_test_${randomUUID().replaceAll('-', '')}`;
  directory = await mkdtemp(join(tmpdir(), 'booking-migrations-'));
});

afterEach(async () => {
  try {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

afterAll(() => pool.end());

function writeMigration(filename: string, sql: string) {
  return writeFile(join(directory, filename), sql);
}

test('applies numeric versions in order and skips recorded migrations', async () => {
  await writeMigration(
    '10_add_marker.sql',
    "INSERT INTO marker VALUES ('tenth');",
  );
  await writeMigration(
    '2_create_marker.sql',
    'CREATE TABLE marker (value text);',
  );

  expect(await runMigrations(pool, { directory, schema })).toEqual([
    '2_create_marker.sql',
    '10_add_marker.sql',
  ]);
  expect(await runMigrations(pool, { directory, schema })).toEqual([]);

  const result = await pool.query(`SELECT value FROM "${schema}".marker`);
  expect(result.rows).toEqual([{ value: 'tenth' }]);
  const recorded = await pool.query(
    `SELECT filename FROM "${schema}".schema_migrations ORDER BY version`,
  );
  expect(recorded.rows).toEqual([
    { filename: '2_create_marker.sql' },
    { filename: '10_add_marker.sql' },
  ]);
});

test('rolls back the pending batch on failure and can retry after correction', async () => {
  await writeMigration(
    '1_create_marker.sql',
    'CREATE TABLE marker (value text);',
  );
  await runMigrations(pool, { directory, schema });

  await writeMigration(
    '2_create_pending.sql',
    'CREATE TABLE pending (value integer);',
  );
  await writeMigration(
    '3_insert_pending.sql',
    'INSERT INTO pending VALUES (1); SELECT 1 / 0;',
  );

  await expect(runMigrations(pool, { directory, schema })).rejects.toThrow(
    'Migration 3_insert_pending.sql failed',
  );
  expect(
    (
      await pool.query('SELECT to_regclass($1) AS pending', [
        `${schema}.pending`,
      ])
    ).rows,
  ).toEqual([{ pending: null }]);
  expect(
    (await pool.query(`SELECT filename FROM "${schema}".schema_migrations`))
      .rows,
  ).toEqual([{ filename: '1_create_marker.sql' }]);

  await writeMigration(
    '3_insert_pending.sql',
    'INSERT INTO pending VALUES (1);',
  );
  expect(await runMigrations(pool, { directory, schema })).toEqual([
    '2_create_pending.sql',
    '3_insert_pending.sql',
  ]);
  expect(
    (await pool.query(`SELECT value FROM "${schema}".pending`)).rows,
  ).toEqual([{ value: 1 }]);
});

test('concurrent runners apply each migration exactly once', async () => {
  await writeMigration(
    '1_create_marker.sql',
    "CREATE TABLE marker (value text); SELECT pg_sleep(0.15); INSERT INTO marker VALUES ('once');",
  );

  const results = await Promise.allSettled([
    runMigrations(pool, { directory, schema }),
    runMigrations(pool, { directory, schema }),
  ]);
  expect(results).toEqual(
    expect.arrayContaining([
      { status: 'fulfilled', value: ['1_create_marker.sql'] },
      { status: 'fulfilled', value: [] },
    ]),
  );
  expect(
    (await pool.query(`SELECT value FROM "${schema}".marker`)).rows,
  ).toEqual([{ value: 'once' }]);
});

test('rejects transaction control inside a migration and rolls back its changes', async () => {
  await writeMigration(
    '1_create_marker.sql',
    'CREATE TABLE marker (value text); COMMIT;',
  );

  await expect(runMigrations(pool, { directory, schema })).rejects.toThrow(
    'Migration 1_create_marker.sql failed',
  );
  const result = await pool.query('SELECT to_regclass($1) AS relation', [
    `${schema}.marker`,
  ]);
  expect(result.rows).toEqual([{ relation: null }]);
});

test('refuses to guess the history of a manually migrated schema', async () => {
  await pool.query(
    `CREATE SCHEMA "${schema}"; CREATE TABLE "${schema}".users (marker text)`,
  );
  await pool.query(`INSERT INTO "${schema}".users VALUES ('keep')`);
  await writeMigration('1_create_users.sql', 'CREATE TABLE users (id uuid);');

  await expect(runMigrations(pool, { directory, schema })).rejects.toThrow(
    /untracked application tables/i,
  );

  expect(
    (await pool.query(`SELECT marker FROM "${schema}".users`)).rows,
  ).toEqual([{ marker: 'keep' }]);
  expect(
    (
      await pool.query('SELECT to_regclass($1) AS history', [
        `${schema}.schema_migrations`,
      ])
    ).rows,
  ).toEqual([{ history: null }]);
});

test('rejects changes to a migration that has already been applied', async () => {
  await writeMigration(
    '1_create_marker.sql',
    'CREATE TABLE marker (value text);',
  );
  await runMigrations(pool, { directory, schema });
  await writeMigration(
    '1_create_marker.sql',
    'CREATE TABLE marker (value integer);',
  );

  await expect(runMigrations(pool, { directory, schema })).rejects.toThrow(
    /migration history does not match files/i,
  );
});
