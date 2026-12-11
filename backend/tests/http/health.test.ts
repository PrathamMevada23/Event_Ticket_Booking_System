import request from 'supertest';
import { expect, test } from 'vitest';
import { createApp } from '../../src/app.js';

test('GET /api/health reports that the API is running', async () => {
  await request(createApp())
    .get('/api/health')
    .expect('Content-Type', /json/)
    .expect(200, { status: 'ok' });
});

test('the health response omits the framework header', async () => {
  const response = await request(createApp()).get('/api/health');
  expect(response.headers).not.toHaveProperty('x-powered-by');
});
