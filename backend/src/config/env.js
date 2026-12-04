import 'dotenv/config';

function parseBooleanEnv(value, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }
  return value.toLowerCase() === 'true';
}

const nodeEnv = process.env.NODE_ENV || 'development';

/**
 * Runtime environment configuration for the Annmitra backend.
 */
export const env = {
  nodeEnv,
  port: Number(process.env.PORT) || 5000,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  authCookieName: process.env.AUTH_COOKIE_NAME || 'annmitra_token',
  cookieSecure: parseBooleanEnv(process.env.COOKIE_SECURE, nodeEnv === 'production'),
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 12,
};

/**
 * Reads the JWT secret from environment variables, failing closed if missing.
 */
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET || env.jwtSecret;
  if (!secret) {
    throw new Error('JWT_SECRET is missing in environment configuration');
  }
  return secret;
}

/**
 * Ensures required environment variables are present before booting the server.
 */
export function assertRequiredEnv() {
  if (!env.databaseUrl) {
    throw new Error('DATABASE_URL is missing in backend/.env');
  }
  getJwtSecret();
}
