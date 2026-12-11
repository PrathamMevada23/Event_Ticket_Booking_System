const DEFAULT_PORT = 3000;
const MAX_TCP_PORT = 65_535;

export function resolvePort(value = String(DEFAULT_PORT)): number {
  const port = Number(value);
  if (!/^[0-9]+$/.test(value) || port < 1 || port > MAX_TCP_PORT) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  return port;
}
