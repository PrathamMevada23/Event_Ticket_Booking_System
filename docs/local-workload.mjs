import { randomUUID, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
const loadBackend = (path) => import('../backend/dist/' + path + '.js');
const { createApp } = await loadBackend('app'),
  { getTestDatabaseConfig } = await loadBackend('config/database'),
  { createDatabasePool } = await loadBackend('database/pool'),
  { runMigrations } = await loadBackend('database/migrations'),
  { signAccessToken } = await loadBackend('features/auth/auth-token');
const config = getTestDatabaseConfig(process.env);
assert.equal(config.port, 5433);
const schema = 'bench_' + randomUUID().replaceAll('-', ''),
  setup = createDatabasePool(config),
  jwtSecret = randomBytes(32).toString('hex');
const pool = createDatabasePool({
  ...config,
  options: '-c search_path=' + schema,
});
await runMigrations(setup, { schema });
let server;
try {
  assert.equal(
    (await pool.query('select current_schema() as s')).rows[0].s,
    schema,
  );
  const app = createApp({ pool, jwtSecret });
  let delay = true;
  server = (await import('node:http'))
    .createServer(async (req, res) => {
      if (delay) {
        delay = false;
        await sleep(3000);
      }
      app(req, res);
    })
    .listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const users = [];
  for (let i = 0; i < 100; i++) {
    const {
      rows: [user],
    } = await pool.query(
      "insert into users(email,password_hash,role) values ($1,'fixture-hash','customer') returning id,role",
      [randomUUID() + '@example.test'],
    );
    users.push(await signAccessToken(user, jwtSecret));
  }
  const delayStart = performance.now();
  const cold = await fetch(base + '/events', {
    headers: { Authorization: 'Bearer ' + users[0] },
  });
  await cold.json();
  assert.equal(cold.status, 200);
  console.log('delayed GET', cold.status, performance.now() - delayStart);
  for (const concurrency of [1, 10, 25, 50, 100]) {
    const {
      rows: [event],
    } = await pool.query(
      "insert into events(event_code,name,venue,category,starts_at,ticket_price_minor,capacity,available_seats) values ($1,'Show','Hall','Concert',now()+interval '1 day',100,$2,$2) returning id",
      ['E' + concurrency, concurrency],
    );
    let latencies = [],
      failures = 0,
      peakClients = 0,
      peakQueue = 0,
      peakRss = 0;
    const sample = setInterval(() => {
      peakClients = Math.max(peakClients, pool.totalCount);
      peakQueue = Math.max(peakQueue, pool.waitingCount);
      peakRss = Math.max(peakRss, process.memoryUsage().rss);
    }, 2);
    const cpu = process.cpuUsage(),
      start = performance.now();
    const results = await Promise.allSettled(
      users.slice(0, concurrency).map(async (token) => {
        async function request(path, method = 'GET', body, status = 200) {
          const requestedAt = performance.now();
          try {
            const response = await fetch(base + path, {
              method,
              headers: {
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(12000),
            });
            assert.equal(response.status, status);
            return await response.json();
          } catch (err) {
            failures++;
            throw err;
          } finally {
            latencies.push(performance.now() - requestedAt);
          }
        }
        await request('/events');
        assert.ok(
          (await request('/events/search?category=concert')).events.some(
            (x) => x.id === event.id,
          ),
        );
        const { booking } = await request(
          '/events/' + event.id + '/book',
          'POST',
          { tickets: 1 },
          201,
        );
        assert.ok(
          (await request('/bookings/me')).bookings.some(
            (x) => x.id === booking.id,
          ),
        );
        await request('/bookings/' + booking.id + '/cancel', 'POST');
        await request('/events');
      }),
    );
    const durationMs = performance.now() - start,
      cpuTime = process.cpuUsage(cpu);
    clearInterval(sample);
    latencies.sort((a, b) => a - b);
    const {
      rows: [row],
    } = await pool.query(
      "select available_seats,capacity,count(b.id)::int as bookings,count(*) filter(where b.status='cancelled')::int as cancelled from events event left join bookings b on b.event_id=event.id where event.id=$1 group by event.id",
      [event.id],
    );
    console.log(
      concurrency,
      latencies.length,
      failures,
      Math.round((latencies.length * 1000) / durationMs),
      ...[0.5, 0.95, 0.99].map((x) =>
        latencies[Math.ceil(x * latencies.length) - 1].toFixed(1),
      ),
      peakClients,
      peakQueue,
      Math.round(peakRss / 1048576),
      Math.round((cpuTime.user + cpuTime.system) / 1000),
      row,
    );
    assert.ok(results.every((x) => x.status === 'fulfilled'));
    assert.ok(Object.values(row).every((x) => x === concurrency));
  }
} finally {
  server?.close();
  await pool.end();
  await setup.query('DROP SCHEMA "' + schema + '" CASCADE');
  await setup.end();
  console.log('schema dropped');
}
