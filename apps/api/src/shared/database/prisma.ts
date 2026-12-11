import { PrismaPg } from '@prisma/adapter-pg';
import { config } from '../../config/index.js';
import { PrismaClient } from '../../generated/prisma/client.js';

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.databaseUrl }),
});

export async function checkDatabaseConnection(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}
