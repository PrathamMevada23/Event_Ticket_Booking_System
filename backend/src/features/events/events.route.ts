import type { BrowserPolicy } from '../auth/browser.js';
import express, { type ErrorRequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { readJsonBody } from '../../http/json-body.js';
import {
  createAuthenticationMiddleware,
  requireRole,
} from '../auth/auth.middleware.js';
import { findUpcomingEvents } from './events.repository.js';
import {
  addSeatsInput,
  createEventInput,
  eventIdInput,
  searchEventsInput,
  updateEventInput,
} from './events.schema.js';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  EventError,
  updateEvent,
} from './events.service.js';

const eventErrors = {
  missing: { status: 404, message: 'Event not found' },
  duplicateCode: { status: 409, message: 'Event code already exists' },
  bookingsExist: {
    status: 409,
    message: 'An event with booking history cannot be deleted',
  },
  startLocked: {
    status: 409,
    message: 'The start time cannot change once an event has booking history',
  },
  seatOverflow: {
    status: 400,
    message: 'The seat addition exceeds the maximum event capacity',
  },
};

const sendEventError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(new Error('Event request failed'));
    return;
  }
  if (error instanceof z.ZodError) {
    response.status(400).json({ error: 'Invalid event input' });
    return;
  }
  if (error instanceof EventError) {
    const { status, message } = eventErrors[error.reason];
    response.status(status).json({ error: message });
    return;
  }
  response.status(500).json({ error: 'Event request failed' });
};

export function createEventsRouter(
  pool: Pool,
  jwtSecret: string,
  policy: BrowserPolicy,
) {
  const router = express.Router();
  const admin = requireRole('admin');
  const readJson = readJsonBody('Invalid event input');
  router.use(createAuthenticationMiddleware(jwtSecret, policy));

  router.get('/', async (_request, response) => {
    response.json({ events: await findUpcomingEvents(pool) });
  });

  router.get('/search', async (request, response) => {
    const filters = searchEventsInput.parse(request.query);
    response.json({ events: await findUpcomingEvents(pool, filters) });
  });

  router.post('/', admin, readJson, async (request, response) => {
    const input = createEventInput.parse(request.body);
    response.status(201).json({ event: await createEvent(pool, input) });
  });

  router.put('/:id', admin, readJson, async (request, response) => {
    const id = eventIdInput.parse(request.params.id);
    const changes = updateEventInput.parse(request.body);
    response.json({ event: await updateEvent(pool, id, changes) });
  });

  router.delete('/:id', admin, async (request, response) => {
    const id = eventIdInput.parse(request.params.id);
    await deleteEvent(pool, id);
    response.status(204).end();
  });

  router.post('/:id/add-seats', admin, readJson, async (request, response) => {
    const id = eventIdInput.parse(request.params.id);
    const { seats } = addSeatsInput.parse(request.body);
    response.json({ event: await addEventSeats(pool, id, seats) });
  });

  router.use(sendEventError);
  return router;
}
