import { useState } from 'react';

const advanced = {
  venue: 'Venue',
  startDate: 'Start date (IST)',
  endDate: 'End date (IST)',
  minPrice: 'Min price (₹)',
  maxPrice: 'Max price (₹)',
};
const fields = { name: 'Event name', category: 'Category', ...advanced };
export type FiltersState = Record<keyof typeof fields, string>;

export function initialFilters(): FiltersState {
  const params = new URLSearchParams(location.search);
  return Object.fromEntries(
    Object.keys(fields).map((key) => [key, params.get(key) ?? '']),
  ) as FiltersState;
}

function minor(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return NaN;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole + fraction.padEnd(2, '0'));
}

export function searchParams(filters: FiltersState) {
  const url = new URLSearchParams();
  const api = new URLSearchParams();
  for (const key of Object.keys(fields) as (keyof FiltersState)[]) {
    const value = filters[key].trim();
    if (!value) continue;
    url.set(key, value);
    if (key === 'minPrice' || key === 'maxPrice') {
      const amount = minor(value);
      if (!Number.isInteger(amount) || amount > 2147483647)
        return {
          error:
            'Enter prices from ₹0 to ₹2,14,74,836.47 with up to two decimal places.',
        };
      api.set(key + 'Minor', String(amount));
    } else if (key === 'startDate' || key === 'endDate') {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value))
      )
        return { error: 'Enter a valid date.' };
      api.set(
        key,
        value +
          (key === 'startDate' ? 'T00:00:00' : 'T23:59:59.999999') +
          '+05:30',
      );
    } else api.set(key, value);
  }
  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  )
    return { error: 'End date must be on or after start date.' };
  if (
    filters.minPrice &&
    filters.maxPrice &&
    minor(filters.minPrice) > minor(filters.maxPrice)
  )
    return { error: 'Maximum price must be at least the minimum price.' };
  return { query: api.toString(), url: url.toString() };
}

export function Filters({
  values,
  categories,
  change,
  error,
}: {
  values: FiltersState;
  categories: string[];
  change: (next: FiltersState) => void;
  error?: string;
}) {
  const keys = Object.keys(advanced) as (keyof typeof advanced)[];
  const count = keys.filter((key) => values[key]).length;
  const [expanded, setExpanded] = useState(count > 0);
  function field(key: keyof FiltersState) {
    return {
      value: values[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        change({ ...values, [key]: e.target.value }),
    };
  }
  return (
    <div className="filters" role="search" aria-label="Programme">
      <div className="search-line">
        <label className="search-box">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 7 7" />
          </svg>
          <span className="sr-only">Event name</span>
          <input
            type="search"
            placeholder="Search events by name"
            {...field('name')}
          />
        </label>
        <select aria-label="Category" {...field('category')}>
          <option value="">All categories</option>
          {categories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button
          className="outline-button"
          aria-expanded={expanded}
          aria-controls="more"
          onClick={() => setExpanded(!expanded)}
        >
          Filters{count ? ' (' + count + ')' : ''}{' '}
          <span aria-hidden="true">{expanded ? '−' : '+'}</span>
        </button>
        {Object.values(values).some(Boolean) && (
          <button
            className="text-action"
            onClick={() =>
              change({
                name: '',
                category: '',
                venue: '',
                startDate: '',
                endDate: '',
                minPrice: '',
                maxPrice: '',
              })
            }
          >
            Reset
          </button>
        )}
      </div>
      <div id="more" hidden={!expanded}>
        {keys.map((key) => (
          <label key={key}>
            {fields[key]}
            <input
              type={key.endsWith('Date') ? 'date' : 'text'}
              inputMode={key.endsWith('Price') ? 'decimal' : undefined}
              {...field(key)}
            />
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
