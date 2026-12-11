import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from '../src/App';

test('identifies the application in the main landmark', () => {
  render(<App />);

  const main = screen.getByRole('main');
  expect(
    within(main).getByRole('heading', {
      level: 1,
      name: 'Event Ticket Booking System',
    }),
  ).toBeTruthy();
});
