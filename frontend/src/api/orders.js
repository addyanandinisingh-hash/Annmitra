import { apiRequest } from './client';

export async function placeOrder(payload) {
  const response = await apiRequest('/orders', { method: 'POST', body: payload });
  return response.data?.order;
}

export async function listBuyerOrders(page = 1, limit = 20) {
  const response = await apiRequest(`/orders?page=${page}&limit=${limit}`, { method: 'GET' });
  return {
    orders: response.data?.orders || [],
    pagination: response.meta?.pagination || { page, limit, total: 0, totalPages: 0 },
  };
}

export async function getBuyerOrder(orderId) {
  const response = await apiRequest(`/orders/${orderId}`, { method: 'GET' });
  return response.data?.order;
}

export async function cancelBuyerOrder(orderId, note) {
  const response = await apiRequest(`/orders/${orderId}/cancel`, {
    method: 'POST',
    body: note ? { note } : {},
  });
  return response.data?.order;
}

export async function cancelBuyerSuborder(orderId, farmerOrderId, note) {
  const response = await apiRequest(`/orders/${orderId}/suborders/${farmerOrderId}/cancel`, {
    method: 'POST',
    body: note ? { note } : {},
  });
  return response.data?.order;
}
