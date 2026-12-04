import { env } from '../config/env.js';
import { getAuthenticatedUser } from '../services/auth.service.js';
import { ForbiddenError, UnauthorizedError } from '../utils/appError.js';
import { verifyAuthToken } from '../utils/authToken.js';

/**
 * Extracts the JWT from the HTTP-only auth cookie or Authorization Bearer header.
 */
function extractToken(req) {
  const cookieName = process.env.AUTH_COOKIE_NAME || env.authCookieName;
  const cookieToken = req.cookies?.[cookieName];
  if (cookieToken) {
    return cookieToken;
  }

  const authHeader = req.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      return bearerToken;
    }
  }

  return null;
}

/**
 * Express middleware that verifies the request's JWT and attaches `req.user`.
 */
export async function authenticate(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    return next(new UnauthorizedError('Authentication token is missing'));
  }

  const decoded = verifyAuthToken(token);
  const userId = Number(decoded?.sub);

  if (!Number.isInteger(userId) || userId <= 0) {
    return next(new UnauthorizedError('Invalid authentication token payload'));
  }

  const user = await getAuthenticatedUser(userId);
  req.user = user;
  req.auth = {
    userId: user.userId,
    roles: user.roles,
  };

  return next();
}

/**
 * Role-based authorization middleware restricting access to allowed roles (FARMER, BUYER, ADMIN).
 */
export function authorize(...allowedRoles) {
  const requiredRoles = allowedRoles.flat();

  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }

    const userRoles = Array.isArray(req.user.roles) ? req.user.roles : [];
    const hasAccess = requiredRoles.some((role) => userRoles.includes(role));

    if (!hasAccess) {
      return next(
        new ForbiddenError('You do not have permission to access this resource')
      );
    }

    return next();
  };
}
