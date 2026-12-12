import { randomBytes, randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import { jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, expect, test, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getIntegrationDatabaseConfig());
const jwtSecret = randomBytes(32).toString('base64url');
vi.mock('argon2', { spy: true });

const api = request(createApp({ pool, jwtSecret }));
const password = ' Login fixture passphrase with spaces ';

afterAll(() => pool.end());

function uniqueEmail() {
  return `login-${randomUUID()}@example.test`;
}

async function seedUser(role: 'customer' | 'admin') {
  const email = uniqueEmail();
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
  const result = await pool.query<{ id: string }>(
    'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
    [email, passwordHash, role],
  );
  return { id: result.rows[0].id, email, passwordHash };
}

test.each(['customer', 'admin'] as const)(
  'normalizes email and issues a signed one-hour JWT for a valid %s login',
  async (role) => {
    const user = await seedUser(role);
    const beforeLogin = Math.floor(Date.now() / 1000);

    const response = await api
      .post('/api/auth/login')
      .send({ email: `  ${user.email.toUpperCase()}  `, password })
      .expect(200)
      .expect('Content-Type', /json/);

    expect(response.body.token).toEqual(expect.any(String));
    const { payload } = await jwtVerify(
      response.body.token,
      new TextEncoder().encode(jwtSecret),
      {
        algorithms: ['HS256'],
        issuer: 'event-booking-api',
        audience: 'event-booking-client',
        requiredClaims: ['sub', 'role', 'iat', 'exp', 'iss', 'aud'],
      },
    );
    expect(payload).toMatchObject({ sub: user.id, role });
    expect(payload.iat).toBeGreaterThanOrEqual(beforeLogin);
    expect(payload.iat).toBeLessThanOrEqual(Math.floor(Date.now() / 1000));
    expect(payload.exp).toBe((payload.iat ?? 0) + 3600);
    for (const secret of [password, user.passwordHash, jwtSecret]) {
      expect(response.text).not.toContain(secret);
      expect(JSON.stringify(payload)).not.toContain(secret);
    }
  },
);

test('returns the same generic 401 for an incorrect password and an unknown account', async () => {
  const user = await seedUser('customer');
  const incorrectPassword = 'Incorrect login fixture password';

  const responses = await Promise.all([
    api
      .post('/api/auth/login')
      .send({ email: user.email, password: incorrectPassword }),
    api
      .post('/api/auth/login')
      .send({ email: uniqueEmail(), password: incorrectPassword }),
  ]);

  expect(responses.map(({ status }) => status)).toEqual([401, 401]);
  for (const response of responses) {
    expect(response.body).toEqual({ error: 'Invalid credentials' });
  }
});

test('performs Argon2id verification even for an unknown account', async () => {
  const verify = vi.mocked(argon2.verify);
  verify.mockClear();
  await api
    .post('/api/auth/login')
    .send({ email: uniqueEmail(), password })
    .expect(401, { error: 'Invalid credentials' });
  expect(verify).toHaveBeenCalledExactlyOnceWith(
    expect.stringMatching(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/),
    password,
  );
});
