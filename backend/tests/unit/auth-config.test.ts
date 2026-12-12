import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import { getAuthConfig } from '../../src/config/auth.js';

test.each(['development', 'test', 'production'])(
  'requires JWT_SECRET in %s without using a fallback',
  (NODE_ENV) => {
    expect(() => getAuthConfig({ NODE_ENV })).toThrow(/JWT_SECRET/);
  },
);

test.each([
  { kind: 'empty', JWT_SECRET: '' },
  { kind: 'blank', JWT_SECRET: ' '.repeat(32) },
  { kind: 'shorter than 32 bytes', JWT_SECRET: 'x'.repeat(31) },
])('rejects a JWT_SECRET that is $kind', ({ JWT_SECRET }) => {
  expect(() => getAuthConfig({ JWT_SECRET })).toThrow(/JWT_SECRET/);
});

test('uses the external JWT secret when it is configured', () => {
  const JWT_SECRET = randomBytes(32).toString('base64url');

  expect(getAuthConfig({ JWT_SECRET }).jwtSecret).toBe(JWT_SECRET);
});
