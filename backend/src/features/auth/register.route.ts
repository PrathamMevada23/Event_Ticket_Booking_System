import express from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { createRegistrationRepository } from './register.repository.js';
import { registerUser } from './register.service.js';

const registrationInput = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
});

const invalidRegistration = { error: 'Invalid registration input' };

export function createRegistrationRouter(pool: Pool) {
  const router = express.Router();
  const readJson = express.json();
  const insertUser = createRegistrationRepository(pool);

  router.post(
    '/register',
    (request, response, next) => {
      readJson(request, response, (error?: unknown) => {
        if (error) {
          // JSON parser errors can contain credentials from the submitted body.
          response.status(400).json(invalidRegistration);
          return;
        }
        next();
      });
    },
    async (request, response) => {
      const input = registrationInput.safeParse(request.body);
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
