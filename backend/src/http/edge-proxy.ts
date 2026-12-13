import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { RequestHandler } from 'express';

export function requireEdgeProxy(secret: string): RequestHandler {
  const expected = Buffer.from(secret);
  return (req, res, next) => {
    const supplied = Buffer.from(req.get('X-Counterfoil-Proxy-Secret') ?? '');
    const ip = req.get('X-Counterfoil-Client-IP');
    delete req.headers['x-counterfoil-proxy-secret'];
    delete req.headers['x-counterfoil-client-ip'];
    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected) ||
      !ip ||
      !isIP(ip)
    ) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    res.locals.edgeClientIp = ip;
    next();
  };
}
