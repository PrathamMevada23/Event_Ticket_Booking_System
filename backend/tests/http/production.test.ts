import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, test } from 'vitest';
import { createApp } from '../../src/app.js';

const frontendDir = mkdtempSync(join(tmpdir(), 'counterfoil-web-'));
afterAll(() => rmSync(frontendDir, { recursive: true, force: true }));
writeFileSync(join(frontendDir, 'index.html'), '<main>Counterfoil</main>');
writeFileSync(join(frontendDir, 'app.js'), 'export {}');
writeFileSync(join(frontendDir, '.env'), 'private');
const api = request(createApp({ frontendDir }));

test.each([
  '/',
  '/events?category=concert',
  '/bookings',
  '/admin',
  '/login',
  '/register',
])('serves %s for browser entry without caching the shell', async (path) => {
  await api
    .get(path)
    .set('Accept', 'text/html')
    .expect(200, '<main>Counterfoil</main>')
    .expect('Cache-Control', /no-cache/)
    .expect('X-Content-Type-Options', 'nosniff');
});
test('static requests never return the SPA for missing assets, private files or non-navigation requests', async () => {
  await api.get('/app.js').expect(200, 'export {}');
  await api.get('/missing.js').expect(404);
  await api.get('/.env').expect(404);
  await api.get('/events').set('Accept', 'application/json').expect(404);
  await api.post('/admin').expect(404);
  await request(createApp()).get('/admin').expect(404);
});
test('API and malformed URL failures reveal neither HTML, query values nor internal paths', async () => {
  await api.get('/api/health').expect(200, { status: 'ok' });
  await api
    .get('/api/unknown?token=private')
    .set('Accept', 'text/html')
    .expect(404, { error: 'Not found' });
  await api.get('/%EF%BF').expect(400, { error: 'Bad request' });
});
