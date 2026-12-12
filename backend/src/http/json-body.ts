import express, { type RequestHandler } from 'express';

export function readJsonBody(errorMessage: string): RequestHandler {
  const readJson = express.json();
  return (request, response, next) => {
    readJson(request, response, (error?: unknown) => {
      if (error) {
        // Parser errors can include sensitive data from the request body.
        response.status(400).json({ error: errorMessage });
        return;
      }
      next();
    });
  };
}
