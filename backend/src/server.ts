import { createApp } from './app.js';
import { resolvePort } from './config/port.js';

const host = '127.0.0.1';
const port = resolvePort(process.env.PORT);

createApp()
  .listen(port, host)
  .once('listening', () => {
    console.log(`API listening at http://${host}:${port}`);
  });
