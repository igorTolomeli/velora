import { execSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import type { TestProject } from 'vitest/node';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { databaseName, maintenanceDatabaseUrl, resolveTestDatabaseUrl } from './database-url.js';

declare module 'vitest' {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

async function ensureDatabaseExists(url: string): Promise<void> {
  const name = databaseName(url);
  const admin = new PrismaClient({
    adapter: new PrismaPg({ connectionString: maintenanceDatabaseUrl(url) }),
  });
  try {
    const rows = await admin.$queryRaw<
      unknown[]
    >`SELECT 1 FROM pg_database WHERE datname = ${name}`;
    if (rows.length === 0) {
      await admin.$executeRawUnsafe(`CREATE DATABASE "${name.replaceAll('"', '""')}"`);
    }
  } finally {
    await admin.$disconnect();
  }
}

export default async function setup(project: TestProject): Promise<void> {
  const url = resolveTestDatabaseUrl();
  await ensureDatabaseExists(url);
  execSync('npx prisma migrate deploy', {
    cwd: project.config.root,
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: 'true' },
    stdio: 'pipe',
  });
  project.provide('testDatabaseUrl', url);
}
