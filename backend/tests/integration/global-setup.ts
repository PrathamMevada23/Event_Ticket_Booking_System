import { randomUUID } from 'node:crypto';
import type { TestProject } from 'vitest/node';
import { getTestDatabaseConfig } from '../../src/config/database.js';
import { runMigrations } from '../../src/database/migrations.js';
import { createDatabasePool } from '../../src/database/pool.js';

export default async function setup(project: TestProject) {
  const schema = `integration_${randomUUID().replaceAll('-', '')}`;
  const pool = createDatabasePool(getTestDatabaseConfig(process.env));

  try {
    await runMigrations(pool, { schema });
  } catch (error) {
    await pool.end();
    throw error;
  }

  project.provide('integrationSchema', schema);
  return async () => {
    try {
      await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await pool.end();
    }
  };
}
