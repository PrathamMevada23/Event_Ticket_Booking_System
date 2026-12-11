import type { Pool } from 'pg';

type RegisteredUser = {
  id: string;
  email: string;
  role: 'customer' | 'admin';
};

export function createRegistrationRepository(pool: Pool) {
  return async (
    email: string,
    passwordHash: string,
  ): Promise<RegisteredUser | null> => {
    const { rows } = await pool.query<RegisteredUser>(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, role`,
      [email, passwordHash],
    );

    return rows[0] ?? null;
  };
}
