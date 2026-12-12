import type { Pool } from 'pg';
import { getDevelopmentDatabaseConfig } from '../config/database.js';
import { credentialsInput } from '../features/auth/auth-request.js';
import { hashPassword } from '../features/auth/register.service.js';
import { withTransaction } from './transaction.js';

export class DevelopmentSeedError extends Error {}

export function getDevelopmentSeedConfig(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV === 'production') {
    throw new DevelopmentSeedError(
      'The seed command is for local development only',
    );
  }

  let database;
  try {
    database = getDevelopmentDatabaseConfig(env);
  } catch {
    throw new DevelopmentSeedError(
      'DATABASE_URL must identify a loopback development database',
    );
  }
  const url = new URL(database.connectionString ?? '');
  if (
    !['127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.search ||
    url.hash
  ) {
    throw new DevelopmentSeedError(
      'DATABASE_URL must identify a loopback development database without URL options',
    );
  }

  const admin = credentialsInput.safeParse({
    email: env.SEED_ADMIN_EMAIL,
    password: env.SEED_ADMIN_PASSWORD,
  });
  if (!admin.success) {
    throw new DevelopmentSeedError(
      'Supply a valid SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (8–128 characters)',
    );
  }
  return { database, admin: admin.data };
}

const sampleEvents = [
  {
    code: 'DEV-CONCERT',
    name: 'Evening concert',
    venue: 'Riverside Hall',
    category: 'concert',
    days: 7,
    price: 149900,
    capacity: 80,
  },
  {
    code: 'DEV-THEATRE',
    name: 'Saturday matinee',
    venue: 'City Theatre',
    category: 'theatre',
    days: 14,
    price: 79900,
    capacity: 50,
  },
  {
    code: 'DEV-CONFERENCE',
    name: 'Community tech meetup',
    venue: 'Market Square',
    category: 'conference',
    days: 21,
    price: 0,
    capacity: 120,
  },
];

export async function seedDevelopment(
  pool: Pool,
  { email, password }: { email: string; password: string },
) {
  const passwordHash = await hashPassword(password);
  return withTransaction(pool, async (client) => {
    const inserted = await client.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, 'admin') ON CONFLICT (email) DO NOTHING`,
      [email, passwordHash],
    );
    const adminCreated = inserted.rowCount === 1;
    if (!adminCreated) {
      const { rows } = await client.query<{ role: string }>(
        'SELECT role FROM users WHERE email = $1',
        [email],
      );
      if (rows[0]?.role !== 'admin') {
        throw new DevelopmentSeedError(
          'The seed email belongs to an existing customer',
        );
      }
    }

    let eventsInserted = 0;
    for (const event of sampleEvents) {
      const result = await client.query(
        `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price_minor, capacity, available_seats)
         VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP + make_interval(days => $5), $6, $7, $7)
         ON CONFLICT (event_code) DO NOTHING`,
        [
          event.code,
          event.name,
          event.venue,
          event.category,
          event.days,
          event.price,
          event.capacity,
        ],
      );
      eventsInserted += result.rowCount ?? 0;
    }

    return { adminCreated, eventsInserted };
  });
}
