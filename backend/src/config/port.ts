import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';

const DEFAULT_PORT = 3000;
const MAX_TCP_PORT = 65_535;

export function resolvePort(value = String(DEFAULT_PORT)): number {
  const port = Number(value);
  if (!/^[0-9]+$/.test(value) || port < 1 || port > MAX_TCP_PORT) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  return port;
}

export function getServerConfig(env: NodeJS.ProcessEnv) {
  const production = env.NODE_ENV === 'production';
  const host = env.HOST ?? (production ? '0.0.0.0' : '127.0.0.1');
  if (!isIP(host) && host !== 'localhost')
    throw new Error('HOST must be an IP address or localhost');
  const hops = env.TRUST_PROXY_HOPS ?? '0';
  if (!/^[0-3]$/.test(hops))
    throw new Error('TRUST_PROXY_HOPS must be 0 through 3');
  const edgeProxySecret = env.COUNTERFOIL_PROXY_SECRET;
  if (
    edgeProxySecret !== undefined &&
    (!/^[a-f0-9]{64}$/.test(edgeProxySecret) || hops !== '0')
  )
    throw new Error(
      'COUNTERFOIL_PROXY_SECRET requires 64 lowercase hex characters and TRUST_PROXY_HOPS=0',
    );
  return {
    edgeProxySecret,
    host,
    port: resolvePort(env.PORT),
    proxyHops: Number(hops),
    frontendDir:
      production && !edgeProxySecret
        ? fileURLToPath(new URL('../../../frontend/dist', import.meta.url))
        : undefined,
  };
}
