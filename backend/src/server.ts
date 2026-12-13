import { createApp } from './app.js';
import { getAuthConfig } from './config/auth.js';
import { getDevelopmentDatabaseConfig } from './config/database.js';
import { getServerConfig } from './config/port.js';
import { createDatabasePool } from './database/pool.js';

const { host, port, frontendDir, proxyHops, edgeProxySecret } = getServerConfig(
  process.env,
);
const auth = getAuthConfig(process.env);
const pool = createDatabasePool(getDevelopmentDatabaseConfig(process.env));
createApp({ pool, ...auth, frontendDir, proxyHops, edgeProxySecret })
  .listen(port, host)
  .once('listening', () => {
    console.log(`Counterfoil listening on ${host} port ${port}`);
  });
