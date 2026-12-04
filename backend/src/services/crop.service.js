import { getPrisma } from '../lib/prisma.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/appError.js';

const cropListingSelect = {
  listingId: true,
  farmerId: true,
  categoryId: true,
  cropName: true,
  hindiName: true,
  description: true,
  pricePerUnit: true,
  unit: true,
  minOrderQty: true,
  availableQty: true,
  harvestDate: true,
  badge: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  category: {
    select: {
      categoryId: true,
      slug: true,
      name: true,
      icon: true,
    },
  },
  farmer: {
    select: {
      userId: true,
      farmName: true,
      farmLocation: true,
      mandiRegion: true,
      isVerified: true,
      user: {
        select: {
          fullName: true,
        },
      },
    },
  },
  images: {
    orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }, { imageId: 'asc' }],
    select: {
      imageId: true,
      listingId: true,
      imageUrl: true,
      isPrimary: true,
      displayOrder: true,
    },
  },
};

function formatCropListing(row) {
  return {
    listingId: row.listingId,
    cropName: row.cropName,
    hindiName: row.hindiName ?? null,
    description: row.description,
    pricePerUnit: Number(row.pricePerUnit),
    unit: row.unit,
    minOrderQty: row.minOrderQty,
    availableQty: row.availableQty,
    isAvailable: row.isActive && row.availableQty > 0,
    harvestDate:
      row.harvestDate instanceof Date
        ? row.harvestDate.toISOString().slice(0, 10)
        : row.harvestDate,
    badge: row.badge ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    category: row.category,
    farmer: {
      userId: row.farmer.userId,
      name: row.farmer.user.fullName,
      farmName: row.farmer.farmName,
      farmLocation: row.farmer.farmLocation,
      mandiRegion: row.farmer.mandiRegion,
      isVerified: row.farmer.isVerified,
    },
    images: row.images,
  };
}

function resolveMarketplaceOrderBy(sort) {
  switch (sort) {
    case 'price_asc':
      return [{ pricePerUnit: 'asc' }, { listingId: 'desc' }];
    case 'price_desc':
      return [{ pricePerUnit: 'desc' }, { listingId: 'desc' }];
    case 'oldest':
      return [{ createdAt: 'asc' }, { listingId: 'asc' }];
    case 'newest':
    default:
      return [{ createdAt: 'desc' }, { listingId: 'desc' }];
  }
}

async function assertListingOwnedByFarmer(db, listingId, farmerId) {
  const listing = await db.cropListing.findUnique({
    where: { listingId },
    select: {
      listingId: true,
      farmerId: true,
    },
  });

  if (!listing) {
    throw new NotFoundError('Crop listing not found');
  }

  if (listing.farmerId !== farmerId) {
    throw new ForbiddenError('You do not have permission to modify this crop listing');
  }

  return listing;
}

/**
 * Public marketplace browsing with search, filters, sorting, and pagination.
 */
export async function listMarketplaceCrops(filters) {
  const prisma = getPrisma();
  const {
    search,
    q,
    category,
    minPrice,
    maxPrice,
    location,
    unit,
    availableOnly = true,
    sort = 'newest',
    page = 1,
    limit = 12,
  } = filters;

  const andConditions = [
    { isActive: true },
    { farmer: { user: { isActive: true } } },
  ];

  if (availableOnly) {
    andConditions.push({ availableQty: { gt: 0 } });
  }

  const searchTerm = search || q;
  if (searchTerm) {
    andConditions.push({
      OR: [
        { cropName: { contains: searchTerm, mode: 'insensitive' } },
        { hindiName: { contains: searchTerm, mode: 'insensitive' } },
        { description: { contains: searchTerm, mode: 'insensitive' } },
        { farmer: { farmName: { contains: searchTerm, mode: 'insensitive' } } },
        { farmer: { farmLocation: { contains: searchTerm, mode: 'insensitive' } } },
        { farmer: { mandiRegion: { contains: searchTerm, mode: 'insensitive' } } },
      ],
    });
  }

  if (category) {
    if (/^\d+$/.test(category)) {
      andConditions.push({ categoryId: Number(category) });
    } else {
      andConditions.push({ category: { slug: category.toLowerCase() } });
    }
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    const priceFilter = {};
    if (minPrice !== undefined) priceFilter.gte = minPrice;
    if (maxPrice !== undefined) priceFilter.lte = maxPrice;
    andConditions.push({ pricePerUnit: priceFilter });
  }

  if (location) {
    andConditions.push({
      OR: [
        { farmer: { farmLocation: { contains: location, mode: 'insensitive' } } },
        { farmer: { mandiRegion: { contains: location, mode: 'insensitive' } } },
      ],
    });
  }

  if (unit) {
    andConditions.push({ unit });
  }

  const where = { AND: andConditions };
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    prisma.cropListing.count({ where }),
    prisma.cropListing.findMany({
      where,
      orderBy: resolveMarketplaceOrderBy(sort),
      skip,
      take: limit,
      select: cropListingSelect,
    }),
  ]);

  return {
    crops: rows.map(formatCropListing),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Retrieves public details for a single active listing.
 */
export async function getPublicCropById(listingId) {
  const prisma = getPrisma();

  const listing = await prisma.cropListing.findFirst({
    where: {
      listingId,
      isActive: true,
      farmer: {
        user: {
          isActive: true,
        },
      },
    },
    select: cropListingSelect,
  });

  if (!listing) {
    throw new NotFoundError('Crop listing not found');
  }

  return formatCropListing(listing);
}

/**
 * Lists all crop listings belonging to the authenticated farmer (including inactive/out-of-stock).
 */
export async function listFarmerCrops(farmerId, { isActive, page = 1, limit = 20 }) {
  const prisma = getPrisma();

  const where = {
    farmerId,
    ...(isActive !== undefined ? { isActive } : {}),
  };

  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    prisma.cropListing.count({ where }),
    prisma.cropListing.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { listingId: 'desc' }],
      skip,
      take: limit,
      select: cropListingSelect,
    }),
  ]);

  return {
    crops: rows.map(formatCropListing),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Creates a new crop listing owned by the authenticated farmer.
 */
export async function createCropListing(farmerId, payload) {
  const prisma = getPrisma();

  const [farmerProfile, category] = await Promise.all([
    prisma.farmerProfile.findUnique({
      where: { userId: farmerId },
      select: { userId: true },
    }),
    prisma.cropCategory.findUnique({
      where: { categoryId: payload.categoryId },
      select: { categoryId: true },
    }),
  ]);

  if (!farmerProfile) {
    throw new BadRequestError(
      'Please complete your farmer profile before creating crop listings'
    );
  }

  if (!category) {
    throw new NotFoundError('Crop category not found');
  }

  const created = await prisma.$transaction(async (tx) => {
    const listing = await tx.cropListing.create({
      data: {
        farmerId,
        categoryId: payload.categoryId,
        cropName: payload.cropName,
        hindiName: payload.hindiName ?? null,
        description: payload.description,
        pricePerUnit: payload.pricePerUnit,
        unit: payload.unit,
        minOrderQty: payload.minOrderQty,
        availableQty: payload.availableQty,
        harvestDate: payload.harvestDate,
        badge: payload.badge ?? null,
        isActive: payload.isActive ?? true,
      },
      select: { listingId: true },
    });

    if (Array.isArray(payload.images) && payload.images.length > 0) {
      const hasExplicitPrimary = payload.images.some((img) => img.isPrimary === true);
      const usedOrders = new Set(
        payload.images
          .map((img) => img.displayOrder)
          .filter((order) => order !== undefined)
      );
      let nextOrder = 0;

      const imageRows = payload.images.map((img, index) => {
        let displayOrder = img.displayOrder;
        if (displayOrder === undefined) {
          while (usedOrders.has(nextOrder)) {
            nextOrder += 1;
          }
          displayOrder = nextOrder;
          usedOrders.add(displayOrder);
          nextOrder += 1;
        }

        return {
          listingId: listing.listingId,
          imageUrl: img.imageUrl,
          isPrimary: hasExplicitPrimary ? Boolean(img.isPrimary) : index === 0,
          displayOrder,
        };
      });

      await tx.listingImage.createMany({ data: imageRows });
    }

    return tx.cropListing.findUniqueOrThrow({
      where: { listingId: listing.listingId },
      select: cropListingSelect,
    });
  });

  return formatCropListing(created);
}

/**
 * Updates a crop listing owned by the authenticated farmer.
 */
export async function updateCropListing(farmerId, listingId, updates) {
  const prisma = getPrisma();

  await assertListingOwnedByFarmer(prisma, listingId, farmerId);

  if (updates.categoryId !== undefined) {
    const category = await prisma.cropCategory.findUnique({
      where: { categoryId: updates.categoryId },
      select: { categoryId: true },
    });

    if (!category) {
      throw new NotFoundError('Crop category not found');
    }
  }

  const data = {};
  for (const field of [
    'categoryId',
    'cropName',
    'hindiName',
    'description',
    'pricePerUnit',
    'unit',
    'minOrderQty',
    'availableQty',
    'harvestDate',
    'badge',
    'isActive',
  ]) {
    if (updates[field] !== undefined) {
      data[field] = updates[field];
    }
  }

  const updated = await prisma.cropListing.update({
    where: { listingId },
    data,
    select: cropListingSelect,
  });

  return formatCropListing(updated);
}

/**
 * Deletes an unreferenced crop listing owned by the authenticated farmer.
 * Blocks deletion with 409 Conflict if orders already reference the listing.
 */
export async function deleteCropListing(farmerId, listingId) {
  const prisma = getPrisma();

  await assertListingOwnedByFarmer(prisma, listingId, farmerId);

  const referencedOrderItems = await prisma.orderItem.count({
    where: { listingId },
  });

  if (referencedOrderItems > 0) {
    throw new ConflictError(
      'Cannot delete crop listing because it is referenced by existing orders'
    );
  }

  await prisma.cropListing.delete({
    where: { listingId },
  });
}

/**
 * Adds image metadata to a crop listing owned by the authenticated farmer.
 */
export async function addListingImage(farmerId, listingId, payload) {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await assertListingOwnedByFarmer(tx, listingId, farmerId);

    const existingImages = await tx.listingImage.findMany({
      where: { listingId },
      orderBy: { displayOrder: 'asc' },
      select: { imageId: true, displayOrder: true, isPrimary: true },
    });

    const shouldBePrimary =
      payload.isPrimary !== undefined ? payload.isPrimary : existingImages.length === 0;

    if (shouldBePrimary) {
      await tx.listingImage.updateMany({
        where: { listingId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const maxDisplayOrder = existingImages.reduce(
      (max, img) => Math.max(max, img.displayOrder),
      -1
    );
    const displayOrder =
      payload.displayOrder !== undefined ? payload.displayOrder : maxDisplayOrder + 1;

    return tx.listingImage.create({
      data: {
        listingId,
        imageUrl: payload.imageUrl,
        isPrimary: shouldBePrimary,
        displayOrder,
      },
      select: {
        imageId: true,
        listingId: true,
        imageUrl: true,
        isPrimary: true,
        displayOrder: true,
      },
    });
  });
}

/**
 * Updates image metadata on a crop listing owned by the authenticated farmer.
 */
export async function updateListingImage(farmerId, listingId, imageId, updates) {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await assertListingOwnedByFarmer(tx, listingId, farmerId);

    const existing = await tx.listingImage.findFirst({
      where: { imageId, listingId },
      select: { imageId: true },
    });

    if (!existing) {
      throw new NotFoundError('Listing image not found');
    }

    if (updates.isPrimary === true) {
      await tx.listingImage.updateMany({
        where: { listingId, isPrimary: true, imageId: { not: imageId } },
        data: { isPrimary: false },
      });
    }

    const data = {};
    if (updates.imageUrl !== undefined) data.imageUrl = updates.imageUrl;
    if (updates.isPrimary !== undefined) data.isPrimary = updates.isPrimary;
    if (updates.displayOrder !== undefined) data.displayOrder = updates.displayOrder;

    return tx.listingImage.update({
      where: { imageId },
      data,
      select: {
        imageId: true,
        listingId: true,
        imageUrl: true,
        isPrimary: true,
        displayOrder: true,
      },
    });
  });
}

/**
 * Deletes image metadata on a crop listing owned by the authenticated farmer.
 */
export async function deleteListingImage(farmerId, listingId, imageId) {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await assertListingOwnedByFarmer(tx, listingId, farmerId);

    const existing = await tx.listingImage.findFirst({
      where: { imageId, listingId },
      select: { imageId: true, isPrimary: true },
    });

    if (!existing) {
      throw new NotFoundError('Listing image not found');
    }

    await tx.listingImage.delete({
      where: { imageId },
    });

    if (existing.isPrimary) {
      const nextImage = await tx.listingImage.findFirst({
        where: { listingId },
        orderBy: [{ displayOrder: 'asc' }, { imageId: 'asc' }],
        select: { imageId: true },
      });

      if (nextImage) {
        await tx.listingImage.update({
          where: { imageId: nextImage.imageId },
          data: { isPrimary: true },
        });
      }
    }
  });
}
