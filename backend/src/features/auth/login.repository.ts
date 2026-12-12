import type { Pool } from 'pg';
import type { Role } from './auth-token.js';

export function createLoginRepository(pool: Pool) {
  return async (email: string) => {
    const { rows } = await pool.query<{
      id: string;
      role: Role;
      password_hash: string;
    }>('SELECT id, role, password_hash FROM users WHERE email = $1', [email]);
    return rows[0] ?? null;
  };
}
