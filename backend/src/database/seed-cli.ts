import {
  DevelopmentSeedError,
  getDevelopmentSeedConfig,
  seedDevelopment,
} from './development-seed.js';
import { createDatabasePool } from './pool.js';

try {
  const { database, admin } = getDevelopmentSeedConfig(process.env);
  const pool = createDatabasePool(database);
  try {
    const { adminCreated, eventsInserted } = await seedDevelopment(pool, admin);
    console.log(
      `Admin: ${adminCreated ? 'created' : 'already exists'}. Sample events inserted: ${eventsInserted}.`,
    );
  } finally {
    await pool.end();
  }
} catch (error) {
  console.error(
    error instanceof DevelopmentSeedError
      ? error.message
      : 'Development seed failed',
  );
  process.exitCode = 1;
}
