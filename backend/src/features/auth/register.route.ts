import { networkLimit } from './limits.js';
import express from 'express';
import type { Pool } from 'pg';
import { readJsonBody } from '../../http/json-body.js';
import { credentialsInput } from './auth-request.js';
import { createRegistrationRepository } from './register.repository.js';
import { registerUser } from './register.service.js';

const invalidRegistration = { error: 'Invalid registration input' };

export function createRegistrationRouter(pool: Pool) {
  const router = express.Router();
  const insertUser = createRegistrationRepository(pool);

  router.post(
    '/register',
    networkLimit(30),
    readJsonBody(invalidRegistration.error),
    async (request, response) => {
      const input = credentialsInput.safeParse(request.body);
      if (!input.success) {
        response.status(400).json(invalidRegistration);
        return;
      }

      try {
        const user = await registerUser(input.data, insertUser);
        if (!user) {
          response.status(409).json({ error: 'Email already registered' });
          return;
        }
        response.status(201).json({ user });
      } catch {
        response.status(500).json({ error: 'Registration failed' });
      }
    },
  );

  return router;
}
