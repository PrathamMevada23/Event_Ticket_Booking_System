import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, expect, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getIntegrationDatabaseConfig());
afterAll(() => pool.end());
const login = '/api/auth/login',
  register = '/api/auth/register';
function client(proxyHops = 0) {
  return request(createApp({ pool, jwtSecret: randomUUID(), proxyHops }));
}

test('failed login budget follows normalized email and client, leaving others behind the same proxy able to sign in', async () => {
  const api = client(1);
  const email = randomUUID() + '@example.test',
    password = randomUUID();
  const attempt = (ip: string, address = email) =>
    api
      .post(login)
      .set('X-Forwarded-For', ip)
      .send({ email: address, password });
  for (let i = 0; i < 10; i++)
    await attempt(
      '192.0.2.' + i + ', 198.51.100.4',
      i % 2 ? email : ' ' + email.toUpperCase() + ' ',
    ).expect(401);
  const denied = await attempt('198.51.100.4')
    .expect(429)
    .expect('Retry-After', /^\d+$/);
  expect(denied.headers['set-cookie']).toBeUndefined();
  expect(denied.text).not.toContain(email);
  await attempt('198.51.100.5').expect(401);
  const other = randomUUID() + '@example.test';
  await api.post(register).send({ email: other, password }).expect(201);
  const success = await attempt('198.51.100.4', other).expect(200);
  expect(success.body.token).toBeTruthy();
  await api
    .get('/api/events')
    .set('Authorization', 'Bearer ' + success.body.token)
    .expect(200);
});
test.each([
  [register, 30],
  [login, 60],
] as const)(
  'direct %s requests cannot evade a shared network limit with spoofed headers',
  async (path, count) => {
    const api = client();
    const send = (i: number) =>
      api
        .post(path)
        .set('X-Forwarded-For', '192.0.2.' + i)
        .send({});
    for (let i = 0; i < count; i++)
      await send(i).expect(path === login ? 401 : 400);
    await send(count).expect(429).expect('Retry-After', /^\d+$/);
    await api
      .post(path === login ? register : login)
      .send({})
      .expect(path === login ? 400 : 401);
    await api.get('/api/auth/session').expect(401);
  },
);
