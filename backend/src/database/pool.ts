import { Pool, type PoolConfig } from 'pg';

export function createDatabasePool(config: PoolConfig): Pool {
  const pool = new Pool({
    max: 10,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30_000,
    ...config,
  });

  pool.on('error', (error: NodeJS.ErrnoException) => {
    console.error('Idle PostgreSQL client failed', error.code ?? 'unknown');
  });
  return pool;
}
