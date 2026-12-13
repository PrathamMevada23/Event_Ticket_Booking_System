import console from 'node:console';
import { URL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { env } from 'node:process';
import express from 'express';
import { createApp } from '../../dist/app.js';
import { getTestDatabaseConfig } from '../../dist/config/database.js';
import { runMigrations } from '../../dist/database/migrations.js';
import { createDatabasePool } from '../../dist/database/pool.js';

if (!env.PLAYWRIGHT_MODULE)
  throw new Error(
    'Set PLAYWRIGHT_MODULE to an absolute Playwright module path',
  );
const { chromium } = await import(env.PLAYWRIGHT_MODULE);
const schema = 'live_' + randomUUID().replaceAll('-', '');
const pool = createDatabasePool({
  ...getTestDatabaseConfig(env),
  options: '-c search_path=' + schema,
});
let browser;
let server;
try {
  await runMigrations(pool, { schema });
  const holder = express();
  server = holder.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  holder.use(
    createApp({
      pool,
      jwtSecret: randomUUID() + randomUUID(),
      appOrigin: origin,
      frontendDir: fileURLToPath(
        new URL('../../../frontend/dist', import.meta.url),
      ),
    }),
  );
  await pool.query(`INSERT INTO events
    (event_code, name, venue, category, starts_at, ticket_price_minor, capacity, available_seats)
    VALUES ('LIVE-SYNC', 'Live inventory', 'Fixture Hall', 'concert', now() + interval '1 day', 1500, 3, 3)`);
  browser = await chromium.launch({
    executablePath: env.PLAYWRIGHT_EXECUTABLE,
  });
  const buyer = await (await browser.newContext()).newPage();
  const observer = await (await browser.newContext()).newPage();

  async function register(page) {
    await page.goto(origin + '/register');
    await page.getByLabel(/email/i).fill(randomUUID() + '@example.test');
    await page.getByLabel(/^password$/i).fill(randomUUID());
    await page.getByRole('button', { name: /create account/i }).click();
    await page.getByText(/3 of 3 left/i).waitFor();
  }
  await register(buyer);
  await register(observer);
  const eventRoute = (request) =>
    request.method() === 'GET' &&
    new URL(request.url()).pathname === '/api/events';
  const observerRead = observer.waitForRequest(eventRoute, { timeout: 20000 });
  await buyer.getByRole('button', { name: /^book/i }).click();
  const bookingWritten = buyer.waitForResponse(
    (response) =>
      response.url().endsWith('/book') &&
      response.request().method() === 'POST',
  );
  await buyer.getByRole('button', { name: /confirm booking/i }).click();
  const booked = await bookingWritten;
  assert.equal(booked.status(), 201);
  assert.equal(booked.request().headers()['x-counterfoil-price'], '1500');
  await buyer.getByRole('dialog', { name: /issued ticket/i }).waitFor();
  await observerRead;
  // The observer receives the new inventory without a reload, focus event or click.
  await observer.getByText(/2 of 3 left/i).waitFor({ timeout: 20000 });
  await observer.getByRole('link', { name: 'My Bookings' }).click();
  await observer.getByText(/no bookings yet/i).waitFor();
  await observer.getByRole('link', { name: /^counterfoil$/i }).press('Enter');
  await observer.getByText(/2 of 3 left/i).waitFor();
  assert.equal(observer.url(), origin + '/events');
  console.log(
    'Two isolated Chromium sessions passed automatic inventory update, booking isolation and wordmark keyboard navigation.',
  );
} finally {
  try {
    await browser?.close();
    if (server) await new Promise((resolve) => server.close(resolve));
    await pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
  } finally {
    await pool.end();
  }
}
