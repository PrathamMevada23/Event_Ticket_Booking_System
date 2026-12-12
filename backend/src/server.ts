import { createApp } from './app.js';
import { getAuthConfig } from './config/auth.js';
import { getDevelopmentDatabaseConfig } from './config/database.js';
import { resolvePort } from './config/port.js';
import { createDatabasePool } from './database/pool.js';

const host = '127.0.0.1';
const port = resolvePort(process.env.PORT);
const pool = createDatabasePool(getDevelopmentDatabaseConfig(process.env));

createApp({ pool, ...getAuthConfig(process.env) })
  .listen(port, host)
  .once('listening', () => {
    console.log(`API listening at http://${host}:${port}`);
  });
