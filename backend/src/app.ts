import express from 'express';
import type { Pool } from 'pg';
import { createLoginRouter } from './features/auth/login.route.js';
import { createRegistrationRouter } from './features/auth/register.route.js';
import { createBookingsRouter } from './features/bookings/bookings.route.js';
import { createEventsRouter } from './features/events/events.route.js';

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
      app.use('/api', createBookingsRouter(pool, jwtSecret));
      app.use('/api/events', createEventsRouter(pool, jwtSecret));
    }
  }

  return app;
}
