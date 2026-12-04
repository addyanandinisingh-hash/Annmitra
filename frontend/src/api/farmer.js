import { ApiError, apiRequest } from './client';
import { adaptCrop } from './marketplace';

export async function getFarmerProfile() {
  const response = await apiRequest('/users/farmer-profile', { method: 'GET' });
  return response.data?.farmerProfile;
}

export async function updateFarmerProfile(payload) {
  try {
    const response = await apiRequest('/users/farmer-profile', { method: 'PATCH', body: payload });
    return response.data?.farmerProfile;
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    const response = await apiRequest('/users/farmer-profile', { method: 'PUT', body: payload });
    return response.data?.farmerProfile;
  }
}

export async function listMyCrops(page = 1, limit = 20) {
  const response = await apiRequest(`/crops/mine?page=${page}&limit=${limit}`, { method: 'GET' });
  return {
    crops: (response.data?.crops || []).map(adaptCrop),
    pagination: response.meta?.pagination || { page, limit, total: 0, totalPages: 0 },
  };
}

function listingPayload(form) {
  return {
    categoryId: Number(form.categoryId),
    cropName: form.cropName.trim(),
    hindiName: form.hindiName.trim() || null,
    description: form.description.trim(),
    pricePerUnit: Number(form.pricePerUnit),
    unit: form.unit.toUpperCase(),
    minOrderQty: Number(form.minOrderQty),
    availableQty: Number(form.availableQty),
    harvestDate: form.harvestDate,
    badge: form.badge.trim() || null,
    ...(form.imageUrl.trim() ? { images: [{ imageUrl: form.imageUrl.trim(), isPrimary: true, displayOrder: 0 }] } : {}),
  };
}

export async function createCropListing(form) {
  const response = await apiRequest('/crops', { method: 'POST', body: listingPayload(form) });
  return adaptCrop(response.data?.crop);
}

export async function updateCropListing(listingId, form) {
  const payload = listingPayload(form);
  delete payload.images;
  const response = await apiRequest(`/crops/${listingId}`, { method: 'PATCH', body: payload });
  return adaptCrop(response.data?.crop);
}

export async function deleteCropListing(listingId) {
  await apiRequest(`/crops/${listingId}`, { method: 'DELETE' });
}

export async function listFarmerOrders(page = 1, limit = 20, status) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status) query.set('status', status);
  const response = await apiRequest(`/orders/farmer?${query.toString()}`, { method: 'GET' });
  return {
    farmerOrders: response.data?.farmerOrders || [],
    pagination: response.meta?.pagination || { page, limit, total: 0, totalPages: 0 },
  };
}

export async function getFarmerOrder(farmerOrderId) {
  const response = await apiRequest(`/orders/farmer/${farmerOrderId}`, { method: 'GET' });
  return response.data?.farmerOrder;
}

export async function updateFarmerOrderStatus(farmerOrderId, status, note) {
  const response = await apiRequest(`/orders/farmer/${farmerOrderId}/status`, {
    method: 'PATCH',
    body: note ? { status, note } : { status },
  });
  return response.data?.farmerOrder;
}
