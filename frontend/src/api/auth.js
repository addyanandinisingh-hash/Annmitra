import { ApiError, apiRequest } from './client';

function mapUser(user) {
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const role = roles.find((entry) => entry === 'FARMER' || entry === 'BUYER')?.toLowerCase() || null;

  if (!user || !role) return null;

  return {
    ...user,
    role,
    roles,
    name: user.name || user.fullName || '',
  };
}

export function normalizeAuthUser(user) {
  return mapUser(user);
}

function requireUser(user) {
  const normalizedUser = mapUser(user);
  if (!normalizedUser) {
    throw new ApiError('The server returned an invalid authenticated user', {
      code: 'INVALID_RESPONSE',
    });
  }
  return normalizedUser;
}

export async function login({ email, password }) {
  const response = await apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  return requireUser(response.data?.user);
}

export async function register({ name, email, password, role }) {
  const response = await apiRequest('/auth/register', {
    method: 'POST',
    body: { name, email, password, role: role.toUpperCase() },
  });
  return requireUser(response.data?.user);
}

export async function restoreSession() {
  const response = await apiRequest('/auth/me', { method: 'GET' });
  return requireUser(response.data?.user);
}

export async function logout() {
  await apiRequest('/auth/logout', { method: 'POST' });
}
