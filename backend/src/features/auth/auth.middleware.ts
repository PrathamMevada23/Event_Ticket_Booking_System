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
): RequestHandler {
  return async (request, response, next) => {
    const token = /^Bearer +([^\s,]+)$/i.exec(
      request.get('Authorization') ?? '',
    )?.[1];
    if (!token) {
      unauthorized(response);
      return;
    }

    try {
      request.auth = await verifyAccessToken(token, jwtSecret);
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
