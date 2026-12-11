import { randomUUID } from 'node:crypto';
import { verify } from 'argon2';
import request from 'supertest';
import { afterAll, expect, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getIntegrationDatabaseConfig());
const api = request(createApp({ pool }));
const validPassword = 'Fixture passphrase for ticket registration';

afterAll(() => pool.end());

function uniqueEmail() {
  return `registration-${randomUUID()}@example.test`;
}

function register(payload: object) {
  return api.post('/api/auth/register').send(payload);
}

async function usersWithEmail(email: string) {
  const result = await pool.query<{
    id: string;
    email: string;
    role: string;
    password_hash: string;
  }>('SELECT id, email, role, password_hash FROM users WHERE email = $1', [
    email,
  ]);
  return result.rows;
}

async function registeredUser(email: string) {
  const rows = await usersWithEmail(email);
  expect(rows).toHaveLength(1);
  return rows[0];
}

test('registers a user and returns the persisted public identity', async () => {
  const email = uniqueEmail();
  const response = await register({ email, password: validPassword })
    .expect(201)
    .expect('Content-Type', /json/);

  const user = await registeredUser(email);
  expect(response.body).toEqual({
    user: { id: user.id, email, role: 'customer' },
  });
});

test('trims and lowercases the email before storing and returning it', async () => {
  const email = uniqueEmail();
  const response = await register({
    email: `  ${email.toUpperCase()}  `,
    password: validPassword,
  }).expect(201);

  expect(response.body.user.email).toBe(email);
  expect(await usersWithEmail(email)).toHaveLength(1);
});

test('rejects an existing email under the same normalized identity', async () => {
  const email = uniqueEmail();
  const seededHash = 'existing-password-hash-fixture';
  await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2)', [
    email,
    seededHash,
  ]);

  const response = await register({
    email: ` ${email.toUpperCase()} `,
    password: validPassword,
  }).expect(409);

  expect(await usersWithEmail(email)).toEqual([
    expect.objectContaining({ password_hash: seededHash }),
  ]);
  expect(response.text).not.toContain(seededHash);
});

test('creates one account when concurrent requests use the same normalized email', async () => {
  const email = uniqueEmail();

  const responses = await Promise.all([
    register({ email, password: validPassword }),
    register({ email: email.toUpperCase(), password: validPassword }),
  ]);

  expect(
    responses.map(({ status }) => status).sort((left, right) => left - right),
  ).toEqual([201, 409]);
  expect(await usersWithEmail(email)).toHaveLength(1);
});

test('rejects a malformed email without inserting an account', async () => {
  const email = `registration-${randomUUID()}-invalid`;

  await register({ email, password: validPassword }).expect(400);

  expect(await usersWithEmail(email)).toEqual([]);
});

test('rejects a request without an email', async () => {
  await register({ password: validPassword }).expect(400);
});

test('rejects a request without a password', async () => {
  const email = uniqueEmail();

  await register({ email }).expect(400);

  expect(await usersWithEmail(email)).toEqual([]);
});

test.each([
  { kind: 'empty', password: '' },
  { kind: 'too short', password: 'abc' },
  { kind: 'seven characters', password: 'abcdefg' },
  { kind: '129 characters', password: 'a'.repeat(129) },
  { kind: 'not a string', password: 1234567890 },
])('rejects a password that is $kind', async ({ password }) => {
  const email = uniqueEmail();

  await register({ email, password }).expect(400);

  expect(await usersWithEmail(email)).toEqual([]);
});

test.each([
  { length: 8, password: 'abcdefgh' },
  { length: 128, password: '🎟'.repeat(128) },
])('accepts a password of $length characters', async ({ password }) => {
  const email = uniqueEmail();
  await register({ email, password }).expect(201);
  const user = await registeredUser(email);
  await expect(verify(user.password_hash, password)).resolves.toBe(true);
});

test('rejects malformed JSON without echoing its contents', async () => {
  const response = await api
    .post('/api/auth/register')
    .set('Content-Type', 'application/json')
    .send(`{"password":"${validPassword}`)
    .expect(400)
    .expect('Content-Type', /json/);

  expect(response.text).not.toContain(validPassword);
});

test('stores verifiable Argon2id hashes with distinct salts for the same password', async () => {
  const firstEmail = uniqueEmail();
  const secondEmail = uniqueEmail();

  await register({ email: firstEmail, password: validPassword }).expect(201);
  await register({ email: secondEmail, password: validPassword }).expect(201);

  const first = await registeredUser(firstEmail);
  const second = await registeredUser(secondEmail);
  expect(first.password_hash).toMatch(/^\$argon2id\$/);
  expect(second.password_hash).toMatch(/^\$argon2id\$/);
  expect(first.password_hash).toContain('$m=19456,t=2,p=1$');
  expect(second.password_hash).toContain('$m=19456,t=2,p=1$');
  expect(first.password_hash.split('$')[4]).not.toBe(
    second.password_hash.split('$')[4],
  );
  await expect(verify(first.password_hash, validPassword)).resolves.toBe(true);
  await expect(verify(second.password_hash, validPassword)).resolves.toBe(true);
  await expect(verify(first.password_hash, 'incorrect password')).resolves.toBe(
    false,
  );
});

test('assigns the customer role by default', async () => {
  const email = uniqueEmail();
  const response = await register({ email, password: validPassword }).expect(
    201,
  );

  expect(response.body.user.role).toBe('customer');
  expect(await usersWithEmail(email)).toEqual([
    expect.objectContaining({ role: 'customer' }),
  ]);
});

test('rejects admin self-registration without inserting an account', async () => {
  const email = uniqueEmail();

  await register({ email, password: validPassword, role: 'admin' }).expect(400);

  expect(await usersWithEmail(email)).toEqual([]);
});

test('excludes the plaintext password and stored hash from the response', async () => {
  const email = uniqueEmail();
  const response = await register({ email, password: validPassword }).expect(
    201,
  );

  const user = await registeredUser(email);
  expect(response.body.user).not.toHaveProperty('password');
  expect(response.body.user).not.toHaveProperty('password_hash');
  expect(response.body.user).not.toHaveProperty('passwordHash');
  expect(response.text).not.toContain(validPassword);
  expect(response.text).not.toContain(user.password_hash);
});
