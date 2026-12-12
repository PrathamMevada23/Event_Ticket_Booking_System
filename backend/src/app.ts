import express from 'express';
import type { Pool } from 'pg';
import { createLoginRouter } from './features/auth/login.route.js';
import { createRegistrationRouter } from './features/auth/register.route.js';

export function createApp({
  pool,
  jwtSecret,
}: { pool?: Pool; jwtSecret?: string } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  if (pool) {
    app.use('/api/auth', createRegistrationRouter(pool));
    if (jwtSecret) {
      app.use('/api/auth', createLoginRouter(pool, jwtSecret));
    }
  }

  return app;
}
