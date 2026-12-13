import type { BrowserPolicy } from '../auth/browser.js';
import express, { type ErrorRequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { readJsonBody } from '../../http/json-body.js';
import { createAuthenticationMiddleware } from '../auth/auth.middleware.js';
import { findUserBookings } from './bookings.repository.js';
import {
  bookingIdInput,
  bookTicketsInput,
  reviewedPriceInput,
} from './bookings.schema.js';
import {
  BookingError,
  bookTickets,
  cancelBooking,
} from './bookings.service.js';

const bookingErrors = {
  eventMissing: { status: 404, message: 'Event not found' },
  bookingMissing: { status: 404, message: 'Booking not found' },
  eventStarted: { status: 409, message: 'The event has already started' },
  insufficientSeats: { status: 409, message: 'Not enough seats are available' },
  priceChanged: { status: 409, message: 'The ticket price changed' },
  alreadyCancelled: {
    status: 409,
    message: 'The booking has already been cancelled',
  },
};

const sendBookingError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(new Error('Booking request failed'));
    return;
  }
  if (error instanceof z.ZodError) {
    response.status(400).json({ error: 'Invalid booking input' });
    return;
  }
  if (error instanceof BookingError) {
    const { status, message } = bookingErrors[error.reason];
    response.status(status).json({ error: message });
    return;
  }
  response.status(500).json({ error: 'Booking request failed' });
};

export function createBookingsRouter(
  pool: Pool,
  jwtSecret: string,
  policy: BrowserPolicy,
) {
  const router = express.Router();
  const authenticate = createAuthenticationMiddleware(jwtSecret, policy);
  const readJson = readJsonBody('Invalid booking input');

  router.post(
    '/events/:id/book',
    authenticate,
    readJson,
    async (request, response) => {
      const eventId = bookingIdInput.parse(request.params.id);
      const { tickets } = bookTicketsInput.parse(request.body);
      const booking = await bookTickets(
        pool,
        eventId,
        request.auth!.userId,
        tickets,
        reviewedPriceInput.parse(request.get('X-Counterfoil-Price')),
      );
      response.status(201).json({ booking });
    },
  );

  router.get('/bookings/me', authenticate, async (request, response) => {
    response.json({
      bookings: await findUserBookings(pool, request.auth!.userId),
    });
  });

  router.post(
    '/bookings/:id/cancel',
    authenticate,
    async (request, response) => {
      const id = bookingIdInput.parse(request.params.id);
      response.json({
        booking: await cancelBooking(pool, id, request.auth!.userId),
      });
    },
  );

  router.use(sendBookingError);
  return router;
}
