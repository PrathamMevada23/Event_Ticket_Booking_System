import { expect, test } from 'vitest';
import { resolvePort } from '../../src/config/port.js';

test('uses port 3000 when PORT is unset', () => {
  expect(resolvePort(undefined)).toBe(3000);
});

test.each([
  ['4100', 4100],
  ['1', 1],
  ['65535', 65535],
])('accepts PORT=%s', (value, port) => {
  expect(resolvePort(value)).toBe(port);
});

test.each(['', '0', '-1', '65536', '3000.5', '3e3', ' 3000'])(
  'rejects PORT=%j',
  (value) => {
    expect(() => resolvePort(value)).toThrow(/PORT/);
  },
);
