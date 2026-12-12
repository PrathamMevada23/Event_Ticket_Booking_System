import { randomBytes, randomUUID } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDatabasePool } from '../../src/database/pool.js';
import { signAccessToken } from '../../src/features/auth/auth-token.js';
import { getIntegrationDatabaseConfig } from '../helpers/test-database.js';

const pool = createDatabasePool(getIntegrationDatabaseConfig());
const jwtSecret = randomBytes(48).toString('base64url');
const origin = 'http://127.0.0.1:5173';
const https = 'https://counterfoil.example.test';
const foreign = 'https://elsewhere.example.test';
const browser = { 'X-Counterfoil': 'browser', Origin: origin };
const login = '/api/auth/login';
const session = '/api/auth/session';
const logout = '/api/auth/logout';
const register = '/api/auth/register';
function site(appOrigin: string) {
  const config = { pool, jwtSecret, appOrigin };
  return request(createApp(config));
}
const api = site(origin);
const password = randomUUID();
async function account(role: 'customer' | 'admin') {
  const email = randomUUID() + '@example.test';
  const { body } = await api
    .post(register)
    .send({ email, password })
    .expect(201);
  const id: string = body.user.id;
  if (role === 'admin')
    await pool.query("UPDATE users SET role='admin' WHERE id=$1", [id]);
  const token = await signAccessToken({ id, role }, jwtSecret);
  return {
    id,
    credentials: { email, password },
    token,
    cookie: 'counterfoil=' + token,
  };
}
let customer: Awaited<ReturnType<typeof account>>;
let admin: typeof customer;
beforeAll(async () => {
  customer = await account('customer');
  admin = await account('admin');
});
afterAll(() => pool.end());

function onlyCookie(response: request.Response) {
  const cookies = response.headers['set-cookie'];
  expect(cookies).toHaveLength(1);
  return cookies[0];
}

test.each([origin, https])(
  'browser login at %s sets a host-only one-hour HttpOnly cookie and restores without rotation',
  async (appOrigin) => {
    const secure = appOrigin === https;
    const client = site(appOrigin);
    const user = secure ? admin : customer;
    const signed = await client
      .post(login)
      .set({ ...browser, Origin: appOrigin })
      .send(user.credentials);
    expect(signed.status).toBe(204);
    expect(signed.text).toBe('');
    expect(signed.headers['cache-control']).toContain('no-store');
    const cookie = onlyCookie(signed);
    const [pair, ...attributes] = cookie.split('; ');
    expect(attributes).toEqual(
      expect.arrayContaining([
        'Path=/',
        'HttpOnly',
        'SameSite=Strict',
        'Max-Age=3600',
      ]),
    );
    expect(attributes.includes('Secure')).toBe(secure);
    expect(cookie).not.toMatch(/; Domain=/i);
    const [name, token] = pair.split('=');
    expect(name).toBe(secure ? '__Host-counterfoil' : 'counterfoil');
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(jwtSecret),
      {
        issuer: 'event-booking-api',
        audience: 'event-booking-client',
        algorithms: ['HS256'],
      },
    );
    expect(payload.sub).toBe(user.id);
    expect(payload.exp).toBe(payload.iat! + 3600);
    const restored = await client.get(session).set('Cookie', pair).expect(200);
    expect(restored.body).toEqual({
      user: { id: user.id, role: secure ? 'admin' : 'customer' },
      expiresAt: new Date(payload.exp! * 1000).toISOString(),
    });
    expect(restored.headers['cache-control']).toContain('no-store');
    expect(restored.headers['set-cookie']).toBeUndefined();
  },
);

test('a failed browser login never issues an authentication cookie', async () => {
  const result = await api
    .post(login)
    .set(browser)
    .send({ ...customer.credentials, password: randomUUID() })
    .expect(401);
  expect(result.headers['set-cookie']).toBeUndefined();
});

test('session restoration rejects absent, invalid and expired credentials', async () => {
  const expired = await new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(admin.id)
    .setIssuedAt(1)
    .setExpirationTime(3601)
    .setIssuer('event-booking-api')
    .setAudience('event-booking-client')
    .sign(new TextEncoder().encode(jwtSecret));
  for (const cookie of ['', 'counterfoil=invalid', 'counterfoil=' + expired]) {
    const result = await api.get(session).set('Cookie', cookie).expect(401);
    expect(result.headers['cache-control']).toContain('no-store');
    expect(result.body).not.toHaveProperty('user');
  }
});

test.each([origin, https])(
  'logout at %s expires the matching cookie even when invalid and leaves signed bearer tokens valid',
  async (appOrigin) => {
    const client = site(appOrigin);
    const name = appOrigin === https ? '__Host-counterfoil' : 'counterfoil';
    for (const value of [customer.token, 'invalid', '']) {
      const response = await client
        .post(logout)
        .set({ ...browser, Origin: appOrigin })
        .set('Cookie', name + '=' + value)
        .expect(204);
      const cookie = onlyCookie(response);
      expect(cookie.startsWith(name + '=;')).toBe(true);
      expect(cookie).toMatch(/Max-Age=0\b|Expires=Thu, 01 Jan 1970/i);
      expect(cookie).toContain('Path=/;');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie.includes('Secure')).toBe(appOrigin === https);
      expect(cookie).not.toContain('Domain=');
    }
    await client
      .get('/api/events')
      .set('Authorization', 'Bearer ' + customer.token)
      .expect(200);
  },
);

test('legacy login remains bearer-only and explicit Authorization takes precedence over ambient cookies', async () => {
  const result = await api.post(login).send(customer.credentials).expect(200);
  expect(result.headers['set-cookie']).toBeUndefined();
  expect(result.body.token).toEqual(expect.any(String));
  await api
    .get('/api/events')
    .set('Authorization', 'Bearer broken')
    .set('Cookie', admin.cookie)
    .expect(401);
  await api
    .post('/api/events')
    .set('Authorization', 'Bearer ' + result.body.token)
    .set('Cookie', admin.cookie)
    .send({})
    .expect(403);
});

test.each([login, register, logout])(
  'browser %s rejects cross-origin requests before changing state',
  async (path) => {
    const email = randomUUID() + '@example.test';
    const result = await api
      .post(path)
      .set({ ...browser, Origin: foreign, Cookie: customer.cookie })
      .send(path === register ? { email, password } : customer.credentials);
    expect(result.status).toBe(403);
    expect(result.headers['set-cookie']).toBeUndefined();
    if (path === register)
      expect(
        (await pool.query('SELECT id FROM users WHERE email=$1', [email]))
          .rowCount,
      ).toBe(0);
  },
);

test('the browser login marker cannot bypass an absent Origin or a spoofed forwarded host', async () => {
  await api
    .post(login)
    .set('X-Counterfoil', 'browser')
    .send(customer.credentials)
    .expect(403);
  await api
    .post(login)
    .set({
      ...browser,
      Origin: foreign,
      'X-Forwarded-Host': 'elsewhere.example.test',
    })
    .send(customer.credentials)
    .expect(403);
});

test('an authenticated cookie reads inventory but cannot cross identities or elevate a customer', async () => {
  await api
    .get('/api/events')
    .set({ Cookie: customer.cookie, 'X-Counterfoil': customer.id })
    .expect(200);
  await api
    .get('/api/bookings/me')
    .set({ Cookie: customer.cookie, 'X-Counterfoil': admin.id })
    .expect(401);
  await api
    .post('/api/events')
    .set({
      Cookie: customer.cookie,
      Origin: origin,
      'X-Counterfoil': customer.id,
    })
    .send({})
    .expect(403);
});

test('cookie writes enforce origin and a non-simple header on booking, cancellation and every admin method', async () => {
  const id = randomUUID();
  const event = '/api/events/' + id;
  const targets = [
    () => api.post('/api/events'),
    () => api.put(event),
    () => api.delete(event),
    () => api.post(event + '/add-seats'),
    () => api.post(event + '/book'),
    () => api.post('/api/bookings/' + id + '/cancel'),
  ];
  for (const action of targets)
    await action()
      .set({ Cookie: admin.cookie, 'X-Counterfoil': admin.id, Origin: foreign })
      .send({})
      .expect(403);
});

test('missing, opaque, wrong-port and sibling origins or a missing marker cannot authorize cookie writes', async () => {
  const target = '/api/events/' + randomUUID() + '/book';
  for (const source of ['', 'null', 'http://127.0.0.1:5174', foreign]) {
    const action = api
      .post(target)
      .set({ Cookie: customer.cookie, 'X-Counterfoil': customer.id });
    if (source) action.set('Origin', source);
    await action.send({ tickets: 1 }).expect(403);
  }
  await api
    .post(target)
    .set({ Cookie: customer.cookie, Origin: origin })
    .send({ tickets: 1 })
    .expect(403);
  await api
    .post(logout)
    .set({ Cookie: customer.cookie, Origin: origin })
    .expect(403);
});

test('same-origin cookies support the real booking lifecycle with owner isolation', async () => {
  const operator = {
    Cookie: admin.cookie,
    Origin: origin,
    'X-Counterfoil': admin.id,
  };
  const owner = {
    Cookie: customer.cookie,
    Origin: origin,
    'X-Counterfoil': customer.id,
  };
  const result = await api
    .post('/api/events')
    .set(operator)
    .send({
      eventCode: randomUUID(),
      name: 'Matinee',
      venue: 'Studio',
      category: 'Film',
      startsAt: '2099-03-01T12:00:00Z',
      capacity: 3,
      ticketPriceMinor: 115,
    })
    .expect(201);
  const target = '/api/events/' + result.body.event.id;
  await api
    .post(target + '/book')
    .set({ ...owner, Origin: foreign })
    .send({ tickets: 1 })
    .expect(403);
  await api
    .post(target + '/book')
    .set({ ...owner, 'X-Counterfoil': admin.id })
    .send({ tickets: 1 })
    .expect(401);
  const booked = await api
    .post(target + '/book')
    .set(owner)
    .send({ tickets: 3 })
    .expect(201);
  const mine = await api.get('/api/bookings/me').set(owner).expect(200);
  expect(mine.body.bookings).toEqual([booked.body.booking]);
  await api.get('/api/bookings/me').set(operator).expect(200, { bookings: [] });
  await api
    .post('/api/bookings/' + booked.body.booking.id + '/cancel')
    .set(owner)
    .expect(200);
});

test('session inspection rejects duplicate cookies and mixed cookie and bearer identities', async () => {
  await api
    .get(session)
    .set('Cookie', customer.cookie + '; ' + admin.cookie)
    .expect(401);
  await api
    .get(session)
    .set('Cookie', customer.cookie)
    .set('Authorization', 'Bearer ' + admin.token)
    .expect(401);
});

test('admin cookies have ordinary customer search and booking rights for their own reservations', async () => {
  const headers = {
    Cookie: admin.cookie,
    Origin: origin,
    'X-Counterfoil': admin.id,
  };
  const name = randomUUID();
  const created = await api
    .post('/api/events')
    .set(headers)
    .send({
      eventCode: name,
      name,
      venue: 'Hall',
      category: 'Music',
      startsAt: '2099-03-01T12:00:00Z',
      capacity: 5,
      ticketPriceMinor: 100,
    })
    .expect(201);
  const id = created.body.event.id;
  const search = await api
    .get('/api/events/search')
    .query({ name })
    .set(headers)
    .expect(200);
  expect(search.body.events[0].id).toBe(id);
  const booked = await api
    .post('/api/events/' + id + '/book')
    .set(headers)
    .send({ tickets: 1 })
    .expect(201);
  const mine = await api.get('/api/bookings/me').set(headers).expect(200);
  expect(mine.body.bookings).toContainEqual(booked.body.booking);
  await api
    .post('/api/bookings/' + booked.body.booking.id + '/cancel')
    .set(headers)
    .expect(200);
});
