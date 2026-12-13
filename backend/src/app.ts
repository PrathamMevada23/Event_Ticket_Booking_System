import { requireEdgeProxy } from './http/edge-proxy.js';
import { localOrigin } from './config/auth.js';
import { browserGuard, browserPolicy } from './features/auth/browser.js';
import express, { type ErrorRequestHandler } from 'express';
import type { Pool } from 'pg';
import { createLoginRouter } from './features/auth/login.route.js';
import { createRegistrationRouter } from './features/auth/register.route.js';
import { createBookingsRouter } from './features/bookings/bookings.route.js';
import { createEventsRouter } from './features/events/events.route.js';

export function createApp({
  pool,
  jwtSecret,
  appOrigin = localOrigin,
  frontendDir,
  proxyHops = 0,
  edgeProxySecret,
}: {
  pool?: Pool;
  jwtSecret?: string;
  appOrigin?: string;
  frontendDir?: string;
  proxyHops?: number;
  edgeProxySecret?: string;
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  if (proxyHops) app.set('trust proxy', proxyHops);
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    res.set('X-Frame-Options', 'DENY');
    next();
  });

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  if (edgeProxySecret) app.use('/api', requireEdgeProxy(edgeProxySecret));

  if (pool) {
    const policy = browserPolicy(appOrigin);
    app.use('/api/auth', browserGuard(policy));
    app.use('/api/auth', createRegistrationRouter(pool));
    if (jwtSecret) {
      app.use('/api/auth', createLoginRouter(pool, jwtSecret, policy));
      app.use('/api', createBookingsRouter(pool, jwtSecret, policy));
      app.use('/api/events', createEventsRouter(pool, jwtSecret, policy));
    }
  }

  const missing: express.RequestHandler = (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  };
  app.use('/api', missing);
  if (frontendDir) {
    app.get(
      ['/', '/events', '/bookings', '/admin', '/login', '/register'],
      (req, res, next) => {
        if (!req.accepts('html')) return next();
        res
          .set('Cache-Control', 'no-cache')
          .sendFile('index.html', { root: frontendDir });
      },
    );
    app.get(
      '/{*asset}',
      express.static(frontendDir, { index: false, redirect: false }),
    );
  }
  app.use(missing);
  const handleError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error?.status;
    if (status === 404) return missing(_req, res, next);
    if (status === 400 || error instanceof URIError) {
      res.status(400).json({ error: 'Bad request' });
      return;
    }
    res.status(500).json({ error: 'Internal server error' });
  };
  app.use(handleError);
  return app;
}
