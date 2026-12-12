import express from 'express';
import type { Pool } from 'pg';
import { readJsonBody } from '../../http/json-body.js';
import { credentialsInput } from './auth-request.js';
import { createLoginRepository } from './login.repository.js';
import { loginUser } from './login.service.js';

const invalidCredentials = { error: 'Invalid credentials' };

export function createLoginRouter(pool: Pool, jwtSecret: string) {
  const router = express.Router();
  const findUser = createLoginRepository(pool);

  router.post(
    '/login',
    readJsonBody('Invalid login input'),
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
        response.set('Cache-Control', 'no-store').status(200).json({ token });
      } catch {
        response.status(500).json({ error: 'Login failed' });
      }
    },
  );
  return router;
}
