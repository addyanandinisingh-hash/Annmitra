import { AppError, NotFoundError } from '../utils/appError.js';
import { sendError } from '../utils/apiResponse.js';
import { formatZodIssues } from './validate.js';

/**
 * Express middleware that forwards unmatched routes to the centralized error handler.
 */
export function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Maps known Prisma error codes/types into safe HTTP responses.
 */
function mapPrismaError(err) {
  switch (err?.code) {
    case 'P2002':
      return {
        statusCode: 409,
        code: 'CONFLICT',
        message: 'A record with this unique value already exists',
        details: err.meta?.target ? { fields: err.meta.target } : undefined,
      };
    case 'P2003':
      return {
        statusCode: 400,
        code: 'FOREIGN_KEY_CONSTRAINT',
        message: 'Referenced record does not exist or violates relational integrity',
      };
    case 'P2025':
      return {
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Requested record was not found',
      };
    case 'P2034':
      return {
        statusCode: 409,
        code: 'TRANSACTION_CONFLICT',
        message: 'The request conflicted with another transaction; please retry',
      };
    default:
      break;
  }

  if (err?.name === 'PrismaClientValidationError') {
    return {
      statusCode: 400,
      code: 'DATABASE_VALIDATION_ERROR',
      message: 'Invalid database query parameters',
    };
  }

  if (err?.name === 'PrismaClientInitializationError') {
    return {
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE',
      message: 'Database service is unavailable',
    };
  }

  return null;
}

/**
 * Centralized Express 5 error-handling middleware.
 */
export function errorHandler(err, _req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  if (err?.name === 'ZodError' && Array.isArray(err.issues)) {
    return sendError(res, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: formatZodIssues(err.issues, 'request'),
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body',
    });
  }

  const prismaMapped = mapPrismaError(err);
  if (prismaMapped) {
    return sendError(res, prismaMapped);
  }

  console.error('Unhandled backend error:', err);

  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
  });
}
