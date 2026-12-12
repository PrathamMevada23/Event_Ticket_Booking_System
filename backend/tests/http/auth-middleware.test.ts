import { randomBytes, randomUUID } from 'node:crypto';
import express from 'express';
import { SignJWT } from 'jose';
import request from 'supertest';
import { test } from 'vitest';
import {
  createAuthenticationMiddleware,
  requireRole,
} from '../../src/features/auth/auth.middleware.js';

const jwtSecret = randomBytes(48).toString('base64url');
const userId = randomUUID();

function protectedApi() {
  const app = express();
  const authenticate = createAuthenticationMiddleware(jwtSecret);
  app.get('/private', authenticate, (req, res) => {
    res.json(req.auth);
  });
  app.get('/admin', authenticate, requireRole('admin'), (_req, res) => {
    res.sendStatus(204);
  });
  app.get('/admin-role-only', requireRole('admin'), (_req, res) => {
    res.sendStatus(204);
  });
  return request(app);
}

function signedToken(
  claims: Record<string, unknown> = {},
  secret = jwtSecret,
  algorithm = 'HS256',
) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    sub: userId,
    role: 'customer',
    iss: 'event-booking-api',
    aud: 'event-booking-client',
    iat: now,
    exp: now + 3600,
    ...claims,
  })
    .setProtectedHeader({ alg: algorithm })
    .sign(new TextEncoder().encode(secret));
}

test('exposes the verified user ID and role to a protected handler', async () => {
  const token = await signedToken();
  const api = protectedApi();

  await api
    .get('/private')
    .set('Authorization', `Bearer ${token}`)
    .expect(200, { userId, role: 'customer' });
});

test('rejects a request without an Authorization header', async () => {
  const api = protectedApi();

  await api.get('/private').expect(401);
});

test.each(['Bearer', 'Bearer not-a-jwt', 'Basic abc.def.ghi'])(
  'rejects a malformed or unsupported Authorization header %s',
  async (header) => {
    const api = protectedApi();

    await api.get('/private').set('Authorization', header).expect(401);
  },
);

test('rejects extra content after an otherwise valid Bearer token', async () => {
  const token = await signedToken();
  const api = protectedApi();

  await api
    .get('/private')
    .set('Authorization', `Bearer ${token} extra`)
    .expect(401);
});

test('rejects a token supplied only in the query string', async () => {
  const token = await signedToken();
  const api = protectedApi();

  await api.get('/private').query({ token }).expect(401);
});

test('rejects an expired token with a valid signature', async () => {
  const expiry = Math.floor(Date.now() / 1000) - 60;
  const token = await signedToken({ iat: expiry - 3600, exp: expiry });
  const api = protectedApi();

  await api.get('/private').set('Authorization', `Bearer ${token}`).expect(401);
});

test('rejects a token signed with a different secret', async () => {
  const token = await signedToken({}, randomBytes(32).toString('base64url'));
  const api = protectedApi();

  await api.get('/private').set('Authorization', `Bearer ${token}`).expect(401);
});

test('rejects a token whose signed payload was changed to admin', async () => {
  const token = await signedToken();
  const [header, payload, signature] = token.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  const tampered = Buffer.from(
    JSON.stringify({ ...claims, role: 'admin' }),
  ).toString('base64url');
  const api = protectedApi();

  await api
    .get('/admin')
    .set('Authorization', `Bearer ${header}.${tampered}.${signature}`)
    .expect(401);
});

test('rejects a token using a different signing algorithm with the configured secret', async () => {
  const token = await signedToken({}, jwtSecret, 'HS384');
  const api = protectedApi();

  await api.get('/private').set('Authorization', `Bearer ${token}`).expect(401);
});

test.each([
  { reason: 'missing issuer', claims: { iss: undefined } },
  { reason: 'wrong issuer', claims: { iss: 'unrelated-api' } },
  { reason: 'missing audience', claims: { aud: undefined } },
  { reason: 'wrong audience', claims: { aud: 'unrelated-client' } },
  { reason: 'missing issued-at time', claims: { iat: undefined } },
  { reason: 'non-numeric issued-at time', claims: { iat: 'invalid' } },
  { reason: 'missing subject', claims: { sub: undefined } },
  { reason: 'non-UUID subject', claims: { sub: 'invalid-user-id' } },
  { reason: 'missing role', claims: { role: undefined } },
  { reason: 'unknown role', claims: { role: 'manager' } },
  { reason: 'missing expiration', claims: { exp: undefined } },
  { reason: 'non-numeric expiration', claims: { exp: 'not-a-timestamp' } },
])('rejects a signed token with $reason', async ({ claims }) => {
  const token = await signedToken(claims);
  const api = protectedApi();

  await api.get('/private').set('Authorization', `Bearer ${token}`).expect(401);
});

test('returns 401 for unauthenticated requests to an admin route', async () => {
  const api = protectedApi();

  await api.get('/admin').expect(401);
  await api.get('/admin-role-only').expect(401);
});

test('returns 403 for a customer requesting an admin resource', async () => {
  const token = await signedToken();
  const api = protectedApi();

  await api.get('/admin').set('Authorization', `Bearer ${token}`).expect(403);
});

test('allows an authenticated admin to access an admin resource', async () => {
  const token = await signedToken({ role: 'admin' });
  const api = protectedApi();

  await api.get('/admin').set('Authorization', `Bearer ${token}`).expect(204);
});
