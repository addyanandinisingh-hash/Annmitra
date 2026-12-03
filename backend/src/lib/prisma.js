import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.ts';
import { env } from '../config/env.js';

let prismaInstance = null;

/**
 * Returns the shared PrismaClient singleton configured with the PostgreSQL adapter.
 */
export function getPrisma() {
  if (!prismaInstance) {
    if (!env.databaseUrl) {
      throw new Error('DATABASE_URL is missing in backend/.env');
    }

    const adapter = new PrismaPg({
      connectionString: env.databaseUrl,
    });

    prismaInstance = new PrismaClient({ adapter });
  }

  return prismaInstance;
}

/**
 * Executes a lightweight query to verify PostgreSQL connectivity.
 */
export async function checkDatabaseHealth() {
  const prisma = getPrisma();
  await prisma.$queryRaw`SELECT 1`;
}

/**
 * Cleanly closes the shared PrismaClient connection pool on process shutdown.
 */
export async function disconnectPrisma() {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
