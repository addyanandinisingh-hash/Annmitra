const DEFAULT_API_BASE_URL = 'http://localhost:5001';

function normalizeBaseUrl(value) {
  const baseUrl = (value || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  return baseUrl.endsWith('/api') ? baseUrl : `${baseUrl}/api`;
}

export const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  let payload = null;

  try {
    payload = isJson ? await response.json() : await response.text();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = payload?.error;
    throw new ApiError(
      error?.message || (typeof payload === 'string' && payload) || `Request failed with status ${response.status}`,
      {
        status: response.status,
        code: error?.code || 'HTTP_ERROR',
        details: error?.details,
      }
    );
  }

  if (!isJson || !payload || payload.success !== true) {
    throw new ApiError('The server returned an invalid response', {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }

  return payload;
}

export async function apiRequest(path, options = {}) {
  const { body, headers, ...requestOptions } = options;
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
      ...requestOptions,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError('Unable to reach the Annmitra server. Please try again.', {
      code: 'NETWORK_ERROR',
    });
  }

  return parseResponse(response);
}

export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
