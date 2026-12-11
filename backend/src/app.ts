import express from 'express';
import type { Pool } from 'pg';
import { createRegistrationRouter } from './features/auth/register.route.js';

export function createApp({ pool }: { pool?: Pool } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  if (pool) {
    app.use('/api/auth', createRegistrationRouter(pool));
  }

  return app;
}
