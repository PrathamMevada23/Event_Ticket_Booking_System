import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { credentialsInput } from './auth-request.js';

function network(request: Request, response: Response) {
  const attested: unknown = response.locals.edgeClientIp;
  const ip = typeof attested === 'string' ? attested : request.ip;
  return ip && isIP(ip) ? ipKeyGenerator(ip) : 'unknown';
}

const options = {
  legacyHeaders: false,
  standardHeaders: 'draft-7',
  message: { error: 'Too many attempts. Try again later.' },
} as const;

// Count even malformed requests before parsing JSON or performing Argon2 work.
export function networkLimit(limit: number) {
  return rateLimit({
    ...options,
    limit,
    windowMs: 60_000,
    keyGenerator: network,
  });
}

export function failedLoginLimit() {
  return rateLimit({
    ...options,
    limit: 10,
    windowMs: 10 * 60_000,
    skipSuccessfulRequests: true,
    keyGenerator(request, response) {
      // Scope failures to this network so a third party cannot lock out an account globally.
      const input = credentialsInput.safeParse(request.body);
      const key = input.success
        ? createHash('sha256').update(input.data.email).digest('hex')
        : 'invalid';
      return network(request, response) + ':' + key;
    },
    skip: (request) => !credentialsInput.safeParse(request.body).success,
  });
}
