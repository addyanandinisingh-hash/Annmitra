/**
 * Sends a standardized success JSON envelope.
 */
export function sendSuccess(res, data = null, { statusCode = 200, message, meta } = {}) {
  const payload = {
    success: true,
    ...(message ? { message } : {}),
    data,
    ...(meta ? { meta } : {}),
  };

  return res.status(statusCode).json(payload);
}

/**
 * Sends a standardized error JSON envelope.
 */
export function sendError(
  res,
  { statusCode = 500, code = 'INTERNAL_ERROR', message = 'Internal server error', details } = {}
) {
  const payload = {
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };

  return res.status(statusCode).json(payload);
}
