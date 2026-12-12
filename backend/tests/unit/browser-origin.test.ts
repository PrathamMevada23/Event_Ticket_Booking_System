import { randomBytes } from 'node:crypto';
import { test, expect } from 'vitest';
import { getAuthConfig } from '../../src/config/auth.js';
const JWT_SECRET = randomBytes(48).toString('hex');
test('local development trusts the Vite browser origin, not its proxy target', () => {
  expect(getAuthConfig({ JWT_SECRET, NODE_ENV: 'development' })).toMatchObject({
    appOrigin: 'http://127.0.0.1:5173',
  });
});
test.each([
  undefined,
  '*',
  'http://counterfoil.example.test',
  'https://user:password@example.test',
  'https://example.test/path',
])('production refuses unsafe APP_ORIGIN %s', (APP_ORIGIN) => {
  expect(() =>
    getAuthConfig({ JWT_SECRET, NODE_ENV: 'production', APP_ORIGIN }),
  ).toThrow(/APP_ORIGIN/);
});
test('the production trust boundary comes from explicit configuration', () => {
  const APP_ORIGIN = 'https://counterfoil.example.test';
  expect(
    getAuthConfig({ JWT_SECRET, NODE_ENV: 'production', APP_ORIGIN }),
  ).toMatchObject({ appOrigin: APP_ORIGIN });
});
