import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const ROOT_ENV_FILE = fileURLToPath(new URL('../../../../.env', import.meta.url));
const TEST_DATABASE_SUFFIX = '_test';

function withDatabaseName(url: string, name: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

function fromRootEnvFile(): string {
  if (!existsSync(ROOT_ENV_FILE)) {
    throw new Error(
      'Integration tests need a database: set TEST_DATABASE_URL or create the root .env file.',
    );
  }
  const env = parseEnv(readFileSync(ROOT_ENV_FILE, 'utf8'));
  const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = env;
  if (!POSTGRES_USER || !POSTGRES_PASSWORD || !POSTGRES_DB) {
    throw new Error(
      'The root .env file must define POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB.',
    );
  }
  const port = env.POSTGRES_HOST_PORT || '5432';
  const user = encodeURIComponent(POSTGRES_USER);
  const password = encodeURIComponent(POSTGRES_PASSWORD);
  return `postgresql://${user}:${password}@localhost:${port}/${POSTGRES_DB}${TEST_DATABASE_SUFFIX}`;
}

/**
 * TEST_DATABASE_URL, else DATABASE_URL with `_test` appended to the database name (inside the API
 * container), else the root .env credentials on localhost (host machine). Refuses any database whose
 * name does not end in `_test`, because the suite truncates every table.
 */
export function resolveTestDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  let url: string;
  if (env.TEST_DATABASE_URL) {
    url = env.TEST_DATABASE_URL;
  } else if (env.DATABASE_URL) {
    url = withDatabaseName(
      env.DATABASE_URL,
      `${databaseName(env.DATABASE_URL)}${TEST_DATABASE_SUFFIX}`,
    );
  } else {
    url = fromRootEnvFile();
  }

  if (!databaseName(url).endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(`Refusing to run integration tests against "${databaseName(url)}".`);
  }
  return url;
}

export function maintenanceDatabaseUrl(testDatabaseUrl: string): string {
  return withDatabaseName(testDatabaseUrl, 'postgres');
}

export { databaseName };
