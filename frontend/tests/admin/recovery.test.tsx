import { fireEvent, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import {
  add,
  change,
  enter,
  error,
  jazz,
  ledgerRow,
  open,
  remove,
  inventory,
} from './fixture';

test('an unchanged capacity in a successful addition response needs reconciliation', async () => {
  const { writes } = await enter({
    write: () => Response.json({ event: jazz }),
  });
  const form = await open(add);
  change(form.getByLabelText(/additional seats/i), '5');
  fireEvent.click(form.getByRole('button', { name: /confirm/i }));
  await form.findByRole('button', { name: /check ledger/i });
  inventory(ledgerRow(), '200', '158', '42');
  expect(writes).toHaveLength(1);
});

test('the irreversible delete action is withdrawn after a booking history conflict', async () => {
  await enter({
    write: () => error(409, 'An event with booking history cannot be deleted'),
  });
  const prompt = await open(remove);
  fireEvent.click(prompt.getByRole('button', { name: remove }));
  await prompt.findByRole('alert');
  expect(prompt.queryByRole('button', { name: remove })).toBeNull();
  expect(screen.getByRole('article', { name: jazz.name })).toBeTruthy();
});
