import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeLiteral, type Pool } from 'pg';
import { withTransaction } from './transaction.js';

const defaultDirectory = fileURLToPath(
  new URL('../../migrations/', import.meta.url),
);

type MigrationOptions = {
  directory?: string;
  schema?: string;
};

async function readMigrations(directory: string) {
  const filenames = (await readdir(directory)).filter((filename) =>
    filename.toLowerCase().endsWith('.sql'),
  );
  if (!filenames.length) {
    throw new Error('No SQL migrations found');
  }

  const versions = new Set<number>();
  const migrations = await Promise.all(
    filenames.map(async (filename) => {
      const match = /^(\d+)_[a-z][a-z0-9_]*\.sql$/.exec(filename);
      const version = Number(match?.[1]);

      if (!Number.isSafeInteger(version) || version < 1) {
        throw new Error(`Invalid migration filename: ${filename}`);
      }
      if (versions.has(version)) {
        throw new Error(`Duplicate migration version: ${version}`);
      }
      versions.add(version);
      const sql = await readFile(join(directory, filename), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      return { filename, version, sql, checksum };
    }),
  );

  return migrations.sort((left, right) => left.version - right.version);
}

export async function runMigrations(
  pool: Pool,
  { directory = defaultDirectory, schema = 'public' }: MigrationOptions = {},
): Promise<string[]> {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) {
    throw new Error('Invalid migration schema name');
  }
  const migrations = await readMigrations(directory);

  return withTransaction(pool, async (client) => {
    // Lock before any catalog changes, including creation of the history table.
    await client.query(
      "SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('event_booking_migrations'), pg_catalog.hashtext($1))",
      [schema],
    );
    await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    await client.query(
      "SELECT pg_catalog.set_config('search_path', pg_catalog.quote_ident($1), true)",
      [schema],
    );
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version bigint PRIMARY KEY,
        filename text NOT NULL,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const history = await client.query<{
      version: string;
      filename: string;
      checksum: string;
    }>(
      'SELECT version::text, filename, checksum FROM schema_migrations ORDER BY schema_migrations.version',
    );
    if (history.rows.length === 0) {
      const untracked = await client.query<{ present: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM pg_catalog.pg_class AS relation
           JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = relation.relnamespace
           WHERE namespace.nspname = $1 AND relation.relname IN ('users', 'events', 'bookings')
         ) AS present`,
        [schema],
      );
      if (untracked.rows[0].present) {
        throw new Error(
          `Schema ${schema} has untracked application tables. Use a fresh schema or reconcile migration history after reviewing the existing schema.`,
        );
      }
    }
    for (const [index, applied] of history.rows.entries()) {
      const migration = migrations[index];
      if (
        !migration ||
        String(migration.version) !== applied.version ||
        migration.filename !== applied.filename ||
        migration.checksum !== applied.checksum
      ) {
        throw new Error(
          `Migration history does not match files at ${applied.filename}`,
        );
      }
    }

    const appliedFilenames: string[] = [];
    for (const migration of migrations.slice(history.rows.length)) {
      try {
        // Executing inside DO keeps transaction control in the runner.
        const body = `BEGIN EXECUTE ${escapeLiteral(migration.sql)}; END;`;
        await client.query(`DO ${escapeLiteral(body)}`);
        await client.query(
          'INSERT INTO schema_migrations (version, filename, checksum) VALUES ($1, $2, $3)',
          [migration.version, migration.filename, migration.checksum],
        );
      } catch (cause) {
        throw new Error(`Migration ${migration.filename} failed`, { cause });
      }
      appliedFilenames.push(migration.filename);
    }
    return appliedFilenames;
  });
}
