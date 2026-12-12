import { localOrigin } from './config/auth.js';
import { browserGuard, browserPolicy } from './features/auth/browser.js';
import express from 'express';
import type { Pool } from 'pg';
import { createLoginRouter } from './features/auth/login.route.js';
import { createRegistrationRouter } from './features/auth/register.route.js';
import { createBookingsRouter } from './features/bookings/bookings.route.js';
import { createEventsRouter } from './features/events/events.route.js';

export function createApp({
  pool,
  jwtSecret,
  appOrigin = localOrigin,
}: { pool?: Pool; jwtSecret?: string; appOrigin?: string } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  if (pool) {
    const policy = browserPolicy(appOrigin);
    app.use('/api', (_req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    });
    app.use('/api/auth', browserGuard(policy));
    app.use('/api/auth', createRegistrationRouter(pool));
    if (jwtSecret) {
      app.use('/api/auth', createLoginRouter(pool, jwtSecret, policy));
      app.use('/api', createBookingsRouter(pool, jwtSecret, policy));
      app.use('/api/events', createEventsRouter(pool, jwtSecret, policy));
    }
  }

  return app;
}
