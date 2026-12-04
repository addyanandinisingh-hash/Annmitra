import jwt from 'jsonwebtoken';
import { env, getJwtSecret } from '../config/env.js';
import { UnauthorizedError } from './appError.js';

const DEFAULT_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Converts JWT expiry strings (e.g. "7d", "12h", "30m", "3600s") into milliseconds.
 */
export function parseDurationToMs(expiresIn) {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn)) {
    return expiresIn * 1000;
  }

  if (typeof expiresIn !== 'string') {
    return DEFAULT_COOKIE_MAX_AGE_MS;
  }

  const trimmed = expiresIn.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }

  const match = trimmed.match(/^(\d+)([smhd])$/i);
  if (!match) {
    return DEFAULT_COOKIE_MAX_AGE_MS;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return amount * multipliers[unit];
}

/**
 * Signs a JWT containing the authenticated user's subject ID and roles.
 */
export function signAuthToken(user) {
  const secret = getJwtSecret();
  const expiresIn = process.env.JWT_EXPIRES_IN || env.jwtExpiresIn;

  return jwt.sign(
    {
      sub: String(user.userId),
      email: user.email,
      roles: user.roles,
    },
    secret,
    { expiresIn }
  );
}

/**
 * Verifies a JWT string and returns its decoded payload.
 */
export function verifyAuthToken(token) {
  const secret = getJwtSecret();

  try {
    return jwt.verify(token, secret);
  } catch (error) {
    if (error?.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Authentication token has expired');
    }
    throw new UnauthorizedError('Invalid authentication token');
  }
}

/**
 * Returns HTTP-only cookie options configured for the active environment.
 */
export function getAuthCookieOptions() {
  const isProd = (process.env.NODE_ENV || env.nodeEnv) === 'production';
  const secure =
    process.env.COOKIE_SECURE !== undefined && process.env.COOKIE_SECURE !== ''
      ? process.env.COOKIE_SECURE.toLowerCase() === 'true'
      : isProd;

  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: parseDurationToMs(process.env.JWT_EXPIRES_IN || env.jwtExpiresIn),
  };
}

/**
 * Attaches the signed JWT as an HTTP-only cookie on the response.
 */
export function setAuthCookie(res, token) {
  const cookieName = process.env.AUTH_COOKIE_NAME || env.authCookieName;
  res.cookie(cookieName, token, getAuthCookieOptions());
}

/**
 * Clears the authentication cookie using matching cookie attributes.
 */
export function clearAuthCookie(res) {
  const cookieName = process.env.AUTH_COOKIE_NAME || env.authCookieName;
  const { maxAge: _maxAge, ...clearOptions } = getAuthCookieOptions();
  res.clearCookie(cookieName, clearOptions);
}
