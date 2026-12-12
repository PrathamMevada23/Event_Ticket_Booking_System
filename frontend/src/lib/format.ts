export const numbers = new Intl.NumberFormat('en-IN');
export function price(paise: number | string | bigint) {
  const amount = BigInt(paise);
  const fraction = amount % 100n;
  return (
    '₹' +
    numbers.format(amount / 100n) +
    (fraction ? '.' + String(fraction).padStart(2, '0') : '')
  );
}
export function ist(options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('en-IN', {
    ...options,
    timeZone: 'Asia/Kolkata',
  });
}
const date = ist({ day: 'numeric', month: 'short', year: 'numeric' });
const time = ist({ hour: 'numeric', minute: '2-digit', hour12: true });
export function when(value: string) {
  const instant = new Date(value);
  return (
    date.format(instant) + ' · ' + time.format(instant).toUpperCase() + ' IST'
  );
}

export function minor(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return NaN;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole + fraction.padEnd(2, '0'));
}
