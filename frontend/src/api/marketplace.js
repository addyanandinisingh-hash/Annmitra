import { API_BASE_URL, apiRequest } from './client';

function resolveImageUrl(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return null;

  try {
    return new URL(imageUrl).toString();
  } catch {
    const backendOrigin = API_BASE_URL.replace(/\/api\/?$/, '');
    return `${backendOrigin}/${imageUrl.replace(/^\/+/, '')}`;
  }
}

export function adaptCategory(category) {
  return {
    id: category.slug,
    categoryId: category.categoryId,
    name: category.name,
    icon: category.icon || '🌾',
    count: category.activeListingsCount ?? 0,
  };
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function adaptCrop(crop) {
  const cropName = String(crop?.cropName ?? crop?.name ?? '').trim();
  const listingId = finiteNumber(crop?.listingId);
  const price = finiteNumber(crop?.pricePerUnit);
  const minOrder = finiteNumber(crop?.minOrderQty);
  const availableQuantity = finiteNumber(crop?.availableQty);
  const images = (crop?.images || []).map((image) => ({
    ...image,
    imageUrl: resolveImageUrl(image.imageUrl),
  }));
  const primaryImage = images[0]?.imageUrl || null;
  const locations = [crop.farmer?.farmLocation, crop.farmer?.mandiRegion]
    .filter(Boolean)
    .join(', ');

  return {
    id: listingId,
    listingId,
    name: cropName,
    cropName,
    hindiName: crop.hindiName || '',
    categoryId: crop.category?.categoryId,
    category: crop.category?.slug || '',
    categoryName: crop.category?.name || crop.category?.slug || 'Produce',
    price,
    unit: String(crop.unit || '').toLowerCase(),
    minOrder,
    availableQuantity,
    isAvailable: crop.isAvailable,
    harvestDate: crop.harvestDate || '',
    description: crop.description || '',
    image: primaryImage,
    images,
    badge: crop.badge || 'Fresh Listing',
    farmer: {
      id: crop.farmer?.userId,
      name: crop.farmer?.name || 'Annmitra Farmer',
      farmName: crop.farmer?.farmName || 'Local Farm',
      location: locations || 'Location not provided',
      rating: null,
      reviewsCount: 0,
      verified: Boolean(crop.farmer?.isVerified),
    },
  };
}

export async function listCategories() {
  const response = await apiRequest('/categories', { method: 'GET' });
  return [
    { id: 'all', name: 'All Categories', icon: '🌾', count: null },
    ...(response.data?.categories || []).map(adaptCategory),
  ];
}

export async function listCrops(query = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });

  const response = await apiRequest(`/crops?${params.toString()}`, { method: 'GET' });
  return {
    crops: (response.data?.crops || []).map(adaptCrop),
    pagination: response.meta?.pagination || { page: 1, limit: 12, total: 0, totalPages: 0 },
  };
}

export async function getCropListing(listingId) {
  const response = await apiRequest(`/crops/${listingId}`, { method: 'GET' });
  return adaptCrop(response.data?.crop);
}
