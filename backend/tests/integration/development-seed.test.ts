import { randomUUID } from 'node:crypto';
import { verify } from 'argon2';
import { afterAll, expect, test } from 'vitest';
import { seedDevelopment } from '../../src/database/development-seed.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getIntegrationDatabaseConfig());
const password = 'seed integration fixture password';
afterAll(() => pool.end());

test('refuses to promote a customer and leaves sample events untouched', async () => {
  const email = `seed-customer-${randomUUID()}@example.test`;
  await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2)', [
    email,
    'existing customer hash fixture',
  ]);
  const before = await pool.query(
    'SELECT id, event_code FROM events ORDER BY id',
  );

  await expect(seedDevelopment(pool, { email, password })).rejects.toThrow(
    /existing customer/i,
  );

  expect(
    (await pool.query('SELECT id, event_code FROM events ORDER BY id')).rows,
  ).toEqual(before.rows);
  expect(
    (
      await pool.query(
        'SELECT role, password_hash FROM users WHERE email = $1',
        [email],
      )
    ).rows,
  ).toEqual([
    { role: 'customer', password_hash: 'existing customer hash fixture' },
  ]);
});

test('creates an Argon2id admin and three upcoming events, preserving rows on rerun', async () => {
  const email = `seed-admin-${randomUUID()}@example.test`;
  expect(await seedDevelopment(pool, { email, password })).toEqual({
    adminCreated: true,
    eventsInserted: 3,
  });
  const {
    rows: [admin],
  } = await pool.query<{ id: string; role: string; password_hash: string }>(
    'SELECT id, role, password_hash FROM users WHERE email = $1',
    [email],
  );
  expect(admin.role).toBe('admin');
  expect(admin.password_hash).toMatch(/^\$argon2id\$/);
  expect(await verify(admin.password_hash, password)).toBe(true);

  const { rows: events } = await pool.query<{
    id: string;
    upcoming: boolean;
    balanced: boolean;
  }>(
    `SELECT id, starts_at > clock_timestamp() AS upcoming, capacity = available_seats AS balanced
     FROM events WHERE event_code LIKE 'DEV-%' ORDER BY event_code`,
  );
  expect(events).toHaveLength(3);
  expect(events.every((event) => event.upcoming && event.balanced)).toBe(true);
  await pool.query('UPDATE events SET name = $2 WHERE id = $1', [
    events[0].id,
    'Edited by developer',
  ]);
  const before = (
    await pool.query(
      "SELECT * FROM events WHERE event_code LIKE 'DEV-%' ORDER BY event_code",
    )
  ).rows;

  expect(
    await seedDevelopment(pool, { email, password: 'Different seed password' }),
  ).toEqual({
    adminCreated: false,
    eventsInserted: 0,
  });

  expect(
    (
      await pool.query(
        "SELECT * FROM events WHERE event_code LIKE 'DEV-%' ORDER BY event_code",
      )
    ).rows,
  ).toEqual(before);
  expect(
    (
      await pool.query(
        'SELECT id, role, password_hash FROM users WHERE email = $1',
        [email],
      )
    ).rows,
  ).toEqual([admin]);
});
