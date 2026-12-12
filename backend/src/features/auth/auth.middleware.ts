import { readCookie, type BrowserPolicy } from './browser.js';
import type { RequestHandler, Response } from 'express';
import { verifyAccessToken, type Role } from './auth-token.js';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: { userId: string; role: Role };
  }
}

function unauthorized(response: Response) {
  response
    .set('WWW-Authenticate', 'Bearer')
    .status(401)
    .json({ error: 'Unauthorized' });
}

export function createAuthenticationMiddleware(
  jwtSecret: string,
  policy?: BrowserPolicy,
): RequestHandler {
  return async (request, response, next) => {
    // Explicit credentials are authoritative, including when malformed.
    const header = request.get('Authorization');
    const cookieMode = header === undefined && !!policy;
    const token =
      header !== undefined
        ? /^Bearer +([^\s,]+)$/i.exec(header)?.[1]
        : policy && readCookie(request, policy);
    if (!token) {
      unauthorized(response);
      return;
    }

    try {
      const { userId, role } = await verifyAccessToken(token, jwtSecret);
      if (cookieMode) {
        const expected = request.get('X-Counterfoil');
        if (
          !['GET', 'HEAD'].includes(request.method) &&
          (!expected || request.get('Origin') !== policy.origin)
        ) {
          response.status(403).json({ error: 'Forbidden' });
          return;
        }
        if (expected !== userId) {
          unauthorized(response);
          return;
        }
      }
      request.auth = { userId, role };
    } catch {
      unauthorized(response);
      return;
    }
    next();
  };
}

export function requireRole(role: Role): RequestHandler {
  return (request, response, next) => {
    if (!request.auth) {
      unauthorized(response);
      return;
    }
    if (request.auth.role !== role) {
      response.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  };
}
