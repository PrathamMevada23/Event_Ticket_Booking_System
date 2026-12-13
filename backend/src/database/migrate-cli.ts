import {
  getDevelopmentDatabaseConfig,
  getTestDatabaseConfig,
} from '../config/database.js';
import { runMigrations } from './migrations.js';
import { createDatabasePool } from './pool.js';

async function migrate(args: string[]) {
  const useTestDatabase = args.length === 1 && args[0] === '--test';
  if (args.length && !useTestDatabase) {
    throw new Error('Usage: migrate-cli [--test]');
  }

  const schema = useTestDatabase ? 'event_booking_test_migrations' : 'public';
  const pool = createDatabasePool(
    useTestDatabase
      ? getTestDatabaseConfig(process.env)
      : getDevelopmentDatabaseConfig(process.env),
  );
  try {
    const applied = await runMigrations(pool, { schema });
    if (applied.length === 0) {
      console.log(`No pending migrations in ${schema}.`);
    } else {
      for (const filename of applied) {
        console.log(`Applied ${filename} in ${schema}.`);
      }
    }
  } finally {
    await pool.end();
  }
}

try {
  await migrate(process.argv.slice(2));
} catch (error) {
  console.error(
    process.env.NODE_ENV !== 'production' && error instanceof Error
      ? error.message
      : 'Database migration failed',
  );
  if (
    process.env.NODE_ENV !== 'production' &&
    error instanceof Error &&
    error.cause instanceof Error &&
    'code' in error.cause
  ) {
    console.error(`PostgreSQL error code: ${error.cause.code}`);
  }
  process.exitCode = 1;
}
