import { fireEvent, screen, within, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { button, concert, enterProgramme, reservation } from './fixture';

async function chooseTwo() {
  fireEvent.click(button(/^book\b/i));
  const desk = within(await screen.findByRole('dialog'));
  fireEvent.click(desk.getByRole('button', { name: /increase|add ticket/i }));
  return desk;
}
const confirm = () => button(/confirm booking/i);

test('the quantity starts at one and cannot exceed the available inventory', async () => {
  await enterProgramme();
  fireEvent.click(button(/^book\b/i));
  const desk = within(await screen.findByRole('dialog'));
  expect(button(/decrease|remove ticket/i).disabled).toBe(true);
  const more = button(/increase|add ticket/i);
  fireEvent.click(more);
  expect(desk.getByText(/₹2,501(\.00)?$/)).toBeTruthy();
  fireEvent.click(more);
  expect(desk.getByText(/₹3,751\.50/)).toBeTruthy();
  expect(more.disabled).toBe(true);
});

test('one pending submission issues only the confirmed server total, even after a price change', async () => {
  let complete!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    complete = resolve;
  });
  let submissions = 0;
  await enterProgramme({
    book: async (request) => {
      submissions++;
      const body = await request.json();
      if (body.tickets !== 2 || Object.keys(body).length !== 1)
        return Response.json(
          { error: 'Invalid booking input' },
          { status: 400 },
        );
      return pending;
    },
  });
  await chooseTwo();
  const submit = confirm();
  fireEvent.click(submit);
  expect(submit.disabled).toBe(true);
  fireEvent.click(submit);
  expect(screen.queryByText(/confirmed/i)).toBeNull();
  complete(Response.json({ booking: reservation }, { status: 201 }));
  expect(await screen.findByText(/₹1,500\.25/)).toBeTruthy();
  expect(screen.getByText(/confirmed/i)).toBeTruthy();
  expect(submissions).toBe(1);
});

test('a race for seats requires explicit acceptance of the new quantity and another confirmation', async () => {
  let attempts = 0;
  await enterProgramme({
    events: () => [{ ...concert, availableSeats: attempts ? 1 : 3 }],
    book: async (request) => {
      attempts++;
      const { tickets } = await request.json();
      if (tickets === 2)
        return Response.json(
          { error: 'Not enough seats are available' },
          { status: 409 },
        );
      if (tickets !== 1) return new Response(null, { status: 400 });
      return Response.json(
        { booking: { ...reservation, tickets: 1, totalPriceMinor: '125050' } },
        { status: 201 },
      );
    },
  });
  await chooseTwo();
  fireEvent.click(confirm());
  const remaining = await screen.findByRole('button', {
    name: /use 1|select 1|choose 1/i,
  });
  expect(attempts).toBe(1);
  fireEvent.click(remaining);
  expect(screen.getByRole('dialog').textContent).toMatch(/total\s*₹1,250\.50/i);
  expect(attempts).toBe(1);
  fireEvent.click(confirm());
  expect(await screen.findByText(/confirmed/i)).toBeTruthy();
  expect(attempts).toBe(2);
});

test.each([
  [409, 'The event has already started', /already started|has started/i],
  [404, 'Event not found', /no longer available|not found/i],
] as const)(
  'a %i for "%s" ends booking without offering a smaller quantity',
  async (status, error, message) => {
    let unavailable = false;
    await enterProgramme({
      events: () => (unavailable ? [] : [concert]),
      book: () => {
        unavailable = true;
        return Response.json({ error }, { status });
      },
    });
    await chooseTwo();
    fireEvent.click(confirm());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /confirm booking/i }),
    ).toBeNull();
  },
);

test('a lost response refreshes inventory and history without retrying or treating a matching record as proof', async () => {
  let attempts = 0;
  let checkedHistory = false;
  let checkedSeats = false;
  await enterProgramme({
    book: () => {
      attempts++;
      throw new TypeError('Connection lost');
    },
    events: () => {
      if (attempts) checkedSeats = true;
      return [{ ...concert, availableSeats: attempts ? 1 : 3 }];
    },
    history: () => {
      if (attempts) checkedHistory = true;
      return Response.json({ bookings: [reservation] });
    },
  });
  await chooseTwo();
  fireEvent.click(confirm());
  expect(
    await screen.findByText(
      /couldn.t (verify|confirm)|unable to (verify|confirm)|uncertain/i,
    ),
  ).toBeTruthy();
  await waitFor(() => expect(checkedHistory && checkedSeats).toBe(true));
  expect(screen.queryByText(/booking confirmed/i)).toBeNull();
  expect(attempts).toBe(1);
});

test('a sellout during confirmation offers a way back without a second submission', async () => {
  let attempts = 0;
  await enterProgramme({
    events: () => [{ ...concert, availableSeats: attempts ? 0 : 3 }],
    book: () => {
      attempts++;
      return Response.json(
        { error: 'Not enough seats are available' },
        { status: 409 },
      );
    },
  });
  const desk = await chooseTwo();
  fireEvent.click(confirm());
  expect(await desk.findByText(/sold out/i)).toBeTruthy();
  expect(desk.queryByRole('button', { name: /confirm booking/i })).toBeNull();
  fireEvent.click(desk.getByRole('button', { name: /back|close|return/i }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(attempts).toBe(1);
});

test('a new price discovered during conflict recovery is disclosed before reconfirmation', async () => {
  let attempts = 0;
  await enterProgramme({
    events: () =>
      attempts
        ? [{ ...concert, availableSeats: 1, ticketPriceMinor: 138075 }]
        : [concert],
    book: () => {
      attempts++;
      return Response.json(
        { error: 'Not enough seats are available' },
        { status: 409 },
      );
    },
  });
  const desk = await chooseTwo();
  fireEvent.click(confirm());
  expect(
    await desk.findByText(/price.*(changed|updated)|new price/i),
  ).toBeTruthy();
  fireEvent.click(
    await desk.findByRole('button', { name: /use 1|select 1|choose 1/i }),
  );
  expect(screen.getByRole('dialog').textContent).toMatch(/total\s*₹1,380\.75/i);
  expect(confirm().disabled).toBe(false);
  expect(attempts).toBe(1);
});
