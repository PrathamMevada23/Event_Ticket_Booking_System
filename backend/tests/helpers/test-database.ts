import { inject } from 'vitest';
import { getTestDatabaseConfig } from '../../src/config/database.js';

export { getTestDatabaseConfig };

declare module 'vitest' {
  interface ProvidedContext {
    integrationSchema: string;
  }
}

export function getIntegrationDatabaseConfig() {
  return {
    ...getTestDatabaseConfig(process.env),
    options: `-c search_path=${inject('integrationSchema')}`,
  };
}
