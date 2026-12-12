import type { Request, RequestHandler, Response } from 'express';
import { lifetimeSeconds, verifyAccessToken } from './auth-token.js';

export function browserPolicy(origin: string) {
  const secure = origin.startsWith('https:');
  return {
    origin,
    name: secure ? '__Host-counterfoil' : 'counterfoil',
    options: { secure, httpOnly: true, sameSite: 'strict' as const, path: '/' },
  };
}
export type BrowserPolicy = ReturnType<typeof browserPolicy>;

export function readCookie(req: Request, policy: BrowserPolicy) {
  const prefix = policy.name + '=';
  // A JWT uses only cookie-safe characters. Reject duplicate names instead of guessing precedence.
  const matches = req
    .get('Cookie')
    ?.split(';')
    .map((item) => item.trim())
    .filter((item) => item.startsWith(prefix));
  return matches?.length === 1 ? matches[0].slice(prefix.length) : undefined;
}

export function browserGuard(policy: BrowserPolicy): RequestHandler {
  return (req, res, next) => {
    const origin = req.get('Origin');
    const marker = req.get('X-Counterfoil');
    const cookieMode =
      marker !== undefined ||
      req.path.toLowerCase().replace(/\/+$/, '') === '/logout';
    if (
      req.method === 'POST' &&
      ((origin !== undefined && origin !== policy.origin) ||
        (cookieMode &&
          (marker !== 'browser' ||
            origin !== policy.origin ||
            req.get('Authorization') !== undefined)))
    ) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  };
}

export function issueCookie(
  res: Response,
  policy: BrowserPolicy,
  token: string,
) {
  res
    .cookie(policy.name, token, {
      ...policy.options,
      maxAge: lifetimeSeconds * 1000,
    })
    .status(204)
    .end();
}

export function restoreSession(
  policy: BrowserPolicy,
  jwtSecret: string,
): RequestHandler {
  return async (req, res) => {
    const token = readCookie(req, policy);
    if (token && req.get('Authorization') === undefined) {
      try {
        const { userId, role, exp } = await verifyAccessToken(token, jwtSecret);
        res.json({
          user: { id: userId, role },
          expiresAt: new Date(exp * 1000).toISOString(),
        });
        return;
      } catch {
        /* Invalid and expired cookies both require a fresh login. */
      }
    }
    res.status(401).json({ error: 'Unauthorized' });
  };
}
