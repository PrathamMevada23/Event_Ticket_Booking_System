import express, { type RequestHandler } from 'express';
import { z } from 'zod';

export const credentialsInput = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
});

export function readAuthJson(errorMessage: string): RequestHandler {
  const readJson = express.json();
  return (request, response, next) => {
    readJson(request, response, (error?: unknown) => {
      if (error) {
        // Parser errors can include credentials from the request body.
        response.status(400).json({ error: errorMessage });
        return;
      }
      next();
    });
  };
}
