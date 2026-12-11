import { randomBytes } from 'node:crypto';
import { expect, test, vi } from 'vitest';

type AuthConfigModule = {
  getAuthConfig: (env: NodeJS.ProcessEnv) => { jwtSecret: string };
};

function loadAuthConfig() {
  return vi.importActual<AuthConfigModule>('../../src/config/auth.js');
}

test.each(['development', 'test', 'production'])(
  'requires JWT_SECRET in %s without using a fallback',
  async (NODE_ENV) => {
    const { getAuthConfig } = await loadAuthConfig();

    expect(() => getAuthConfig({ NODE_ENV })).toThrow(/JWT_SECRET/);
  },
);

test.each([
  { kind: 'empty', JWT_SECRET: '' },
  { kind: 'blank', JWT_SECRET: ' '.repeat(32) },
  { kind: 'shorter than 32 bytes', JWT_SECRET: 'x'.repeat(31) },
])('rejects a JWT_SECRET that is $kind', async ({ JWT_SECRET }) => {
  const { getAuthConfig } = await loadAuthConfig();

  expect(() => getAuthConfig({ JWT_SECRET })).toThrow(/JWT_SECRET/);
});

test('uses the external JWT secret when it is configured', async () => {
  const { getAuthConfig } = await loadAuthConfig();
  const JWT_SECRET = randomBytes(32).toString('base64url');

  expect(getAuthConfig({ JWT_SECRET }).jwtSecret).toBe(JWT_SECRET);
});
