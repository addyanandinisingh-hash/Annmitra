import { ApiError, apiRequest } from './client';

export async function getUserProfile() {
  const response = await apiRequest('/users/profile', { method: 'GET' });
  return response.data?.profile;
}

export async function updateUserProfile(payload) {
  const response = await apiRequest('/users/profile', {
    method: 'PATCH',
    body: payload,
  });
  return response.data?.profile;
}

export async function getBuyerProfile() {
  const response = await apiRequest('/users/buyer-profile', { method: 'GET' });
  return response.data?.buyerProfile;
}

export async function updateBuyerProfile(payload) {
  try {
    const response = await apiRequest('/users/buyer-profile', {
      method: 'PATCH',
      body: payload,
    });
    return response.data?.buyerProfile;
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;

    const response = await apiRequest('/users/buyer-profile', {
      method: 'PUT',
      body: payload,
    });
    return response.data?.buyerProfile;
  }
}

export async function listAddresses() {
  const response = await apiRequest('/addresses', { method: 'GET' });
  return response.data?.addresses || [];
}

export async function createAddress(payload) {
  const response = await apiRequest('/addresses', {
    method: 'POST',
    body: payload,
  });
  return response.data?.address;
}

export async function updateAddress(addressId, payload) {
  const response = await apiRequest(`/addresses/${addressId}`, {
    method: 'PATCH',
    body: payload,
  });
  return response.data?.address;
}

export async function deleteAddress(addressId) {
  await apiRequest(`/addresses/${addressId}`, { method: 'DELETE' });
}

export async function setDefaultAddress(addressId) {
  const response = await apiRequest(`/addresses/${addressId}/default`, {
    method: 'PATCH',
  });
  return response.data?.address;
}
