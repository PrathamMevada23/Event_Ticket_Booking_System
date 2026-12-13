import { spawnSync } from 'node:child_process';
import { expect, test } from 'vitest';
import { getServerConfig } from '../../src/config/port.js';
import { getDevelopmentDatabaseConfig } from '../../src/config/database.js';

test('defaults to a direct loopback server, binding the assigned production port only when configured', () => {
  expect(getServerConfig({})).toMatchObject({
    host: '127.0.0.1',
    port: 3000,
    proxyHops: 0,
    frontendDir: undefined,
  });
  expect(
    getServerConfig({
      NODE_ENV: 'production',
      PORT: '10000',
      TRUST_PROXY_HOPS: '1',
    }),
  ).toMatchObject({
    host: '0.0.0.0',
    port: 10000,
    proxyHops: 1,
    frontendDir: expect.stringMatching(/frontend\/dist$/),
  });
  expect(getServerConfig({ HOST: '::1' }).host).toBe('::1');
});
test('invalid bind addresses and broad proxy trust fail closed', () => {
  expect(() => getServerConfig({ HOST: 'https://host.invalid' })).toThrow(
    /HOST/,
  );
  for (const value of ['true', '-1', '1.5', '999'])
    expect(() => getServerConfig({ TRUST_PROXY_HOPS: value })).toThrow(
      /TRUST_PROXY_HOPS/,
    );
});
test('production database requires verified TLS and refuses unsafe overrides', () => {
  const configure = (query: string) =>
    getDevelopmentDatabaseConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://db.example.test/app' + query,
    });
  for (const query of [
    '',
    '?sslmode=disable',
    '?sslmode=verify-full&sslmode=no-verify',
    '?sslmode=verify-full&ssl=false',
  ])
    expect(() => configure(query)).toThrow(/DATABASE_URL/);
  expect(
    configure('?sslmode=verify-full&channel_binding=require').connectionString,
  ).toContain('verify-full');
});

test('production migration failures keep driver details out of deployment logs', () => {
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'src/database/migrate-cli.ts'],
    {
      encoding: 'utf8',
      env: {
        NODE_ENV: 'production',
        DATABASE_URL:
          'postgresql://127.0.0.1:1/app?sslmode=verify-full&sslcert=/private/absent-test-client.pem',
      },
    },
  );
  expect(result.status).toBe(1);
  expect(result.stderr.trim()).toBe('Database migration failed');
  expect(result.stdout).not.toContain('absent-test-client');
});
