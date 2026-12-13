import { issueCookie, restoreSession, type BrowserPolicy } from './browser.js';
import { networkLimit, failedLoginLimit } from './limits.js';
import express from 'express';
import type { Pool } from 'pg';
import { readJsonBody } from '../../http/json-body.js';
import { credentialsInput } from './auth-request.js';
import { createLoginRepository } from './login.repository.js';
import { loginUser } from './login.service.js';

const invalidCredentials = { error: 'Invalid credentials' };

export function createLoginRouter(
  pool: Pool,
  jwtSecret: string,
  policy: BrowserPolicy,
) {
  const router = express.Router();
  const findUser = createLoginRepository(pool);

  router.get('/session', restoreSession(policy, jwtSecret));
  router.post('/logout', (_req, res) => {
    res.clearCookie(policy.name, policy.options).status(204).end();
  });

  router.post(
    '/login',
    networkLimit(60),
    readJsonBody('Invalid login input'),
    failedLoginLimit(),
    async (request, response) => {
      const input = credentialsInput.safeParse(request.body);
      if (!input.success) {
        response.status(401).json(invalidCredentials);
        return;
      }

      try {
        const token = await loginUser(input.data, findUser, jwtSecret);
        if (!token) {
          response.status(401).json(invalidCredentials);
          return;
        }
        if (request.get('X-Counterfoil') === 'browser')
          issueCookie(response, policy, token);
        else response.status(200).json({ token });
      } catch {
        response.status(500).json({ error: 'Login failed' });
      }
    },
  );
  return router;
}
