import 'dotenv/config';

/**
 * Runtime environment configuration for the Annmitra backend.
 */
export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
};

/**
 * Ensures required environment variables are present before booting the server.
 */
export function assertRequiredEnv() {
  if (!env.databaseUrl) {
    throw new Error('DATABASE_URL is missing in backend/.env');
  }
}
