import { ValidationError } from '../utils/appError.js';

/**
 * Formats Zod validation issues into consistent API error details.
 */
export function formatZodIssues(issues, location) {
  return issues.map((issue) => ({
    location,
    path: issue.path.join('.') || location,
    message: issue.message,
    code: issue.code,
  }));
}

/**
 * Validates Express request segments (`body`, `query`, `params`) with Zod schemas.
 * Parsed values are stored on `req.validated`.
 */
export function validate(schemas = {}) {
  return (req, _res, next) => {
    const errors = [];
    const validated = {};

    for (const segment of ['params', 'query', 'body']) {
      const schema = schemas[segment];
      if (!schema) {
        continue;
      }

      const rawValue = req[segment] ?? {};
      const result = schema.safeParse(rawValue);

      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues, segment));
        continue;
      }

      validated[segment] = result.data;
      if (segment === 'body' || segment === 'params') {
        req[segment] = result.data;
      }
    }

    if (errors.length > 0) {
      return next(new ValidationError('Request validation failed', errors));
    }

    req.validated = {
      ...(req.validated || {}),
      ...validated,
    };

    return next();
  };
}
