import { fireEvent, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { button, concert, enterProgramme } from './fixture';

function change(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

test('a category from the API can be selected and cleared after an empty result', async () => {
  const event = { ...concert, category: 'Sound & Light' };
  await enterProgramme({
    events: () => [event],
    search: (_, url) => {
      const category = url.searchParams.get('category');
      return Response.json({
        events: category === event.category ? [] : [event],
      });
    },
  });
  const category = screen.getByRole<HTMLSelectElement>('combobox', {
    name: /category/i,
  });
  const option = screen.getByRole<HTMLOptionElement>('option', {
    name: event.category,
  });
  fireEvent.change(category, { target: { value: option.value } });
  expect(
    await screen.findByText(/no (matching events|events match)/i),
  ).toBeTruthy();
  expect(screen.queryByRole('heading', { name: concert.name })).toBeNull();
  fireEvent.click(button(/reset|clear (all|filters)/i));
  expect(
    await screen.findByRole('heading', { name: concert.name }),
  ).toBeTruthy();
});

test('combines literal name and venue with inclusive IST dates and exact rupee bounds on the server', async () => {
  const match = {
    ...concert,
    id: crypto.randomUUID(),
    eventCode: 'EV-043',
    name: 'Brass + Strings',
    venue: 'Hall & Co',
  };
  await enterProgramme({
    search: (_, url) => {
      const q = url.searchParams;
      const correct =
        q.get('name') === 'Brass +' &&
        q.get('venue') === 'Hall &' &&
        Date.parse(q.get('startDate') ?? '') ===
          Date.parse('2099-02-13T18:30:00Z') &&
        Date.parse(q.get('endDate') ?? '') ===
          Date.parse('2099-02-14T18:29:59.999Z') &&
        q.get('minPriceMinor') === '29' &&
        q.get('maxPriceMinor') === '125050';
      return Response.json({ events: correct ? [match] : [] });
    },
  });
  change(/event name|search events/i, 'Brass +');
  const expand = screen.queryByRole('button', { name: /^(more )?filters$/i });
  if (expand) fireEvent.click(expand);
  change(/venue/i, 'Hall &');
  change(/start date|from date/i, '2099-02-14');
  change(/end date|to date/i, '2099-02-14');
  change(/min(imum)? price/i, '0.29');
  change(/max(imum)? price/i, '1250.50');
  const apply = screen.queryByRole('button', { name: /apply/i });
  if (apply) fireEvent.click(apply);
  expect(await screen.findByRole('heading', { name: match.name })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: concert.name })).toBeNull();
});

test('a sold-out event remains visible with booking disabled', async () => {
  await enterProgramme({ events: () => [{ ...concert, availableSeats: 0 }] });
  expect(button(/^book\b/i).disabled).toBe(true);
  expect(screen.getByText(/sold out/i)).toBeTruthy();
});

test('category choices combine case variants without changing the label', async () => {
  await enterProgramme({
    events: () => [
      { ...concert, category: 'Concert' },
      {
        ...concert,
        id: crypto.randomUUID(),
        name: 'Second show',
        category: 'concert',
      },
    ],
  });
  const choices = screen.getAllByRole('option', { name: /^concert$/i });
  expect(choices).toHaveLength(1);
  expect(choices[0].textContent).toBe('Concert');
});
