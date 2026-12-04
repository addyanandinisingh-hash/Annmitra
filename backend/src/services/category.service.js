import { getPrisma } from '../lib/prisma.js';
import { ConflictError, NotFoundError } from '../utils/appError.js';

const categorySelect = {
  categoryId: true,
  slug: true,
  name: true,
  icon: true,
};

/**
 * Lists all crop categories along with active, in-stock listing counts.
 */
export async function listCategories() {
  const prisma = getPrisma();

  const [categories, activeCounts] = await Promise.all([
    prisma.cropCategory.findMany({
      orderBy: { categoryId: 'asc' },
      select: categorySelect,
    }),
    prisma.cropListing.groupBy({
      by: ['categoryId'],
      where: {
        isActive: true,
        availableQty: { gt: 0 },
        farmer: {
          user: {
            isActive: true,
          },
        },
      },
      _count: { _all: true },
    }),
  ]);

  const countByCategoryId = new Map(
    activeCounts.map((entry) => [entry.categoryId, entry._count._all])
  );

  return categories.map((category) => ({
    ...category,
    activeListingsCount: countByCategoryId.get(category.categoryId) ?? 0,
  }));
}

/**
 * Retrieves category details by numeric categoryId or slug.
 */
export async function getCategoryByIdentifier(identifier) {
  const prisma = getPrisma();
  const isNumericId = /^\d+$/.test(identifier);

  const category = await prisma.cropCategory.findUnique({
    where: isNumericId
      ? { categoryId: Number(identifier) }
      : { slug: identifier.toLowerCase() },
    select: categorySelect,
  });

  if (!category) {
    throw new NotFoundError('Crop category not found');
  }

  const activeListingsCount = await prisma.cropListing.count({
    where: {
      categoryId: category.categoryId,
      isActive: true,
      availableQty: { gt: 0 },
      farmer: {
        user: {
          isActive: true,
        },
      },
    },
  });

  return {
    ...category,
    activeListingsCount,
  };
}

/**
 * Creates a new crop category (ADMIN only).
 */
export async function createCategory({ slug, name, icon }) {
  const prisma = getPrisma();

  return prisma.cropCategory.create({
    data: {
      slug: slug.toLowerCase(),
      name,
      icon,
    },
    select: categorySelect,
  });
}

/**
 * Updates an existing crop category (ADMIN only).
 */
export async function updateCategory(categoryId, updates) {
  const prisma = getPrisma();

  const existing = await prisma.cropCategory.findUnique({
    where: { categoryId },
    select: { categoryId: true },
  });

  if (!existing) {
    throw new NotFoundError('Crop category not found');
  }

  const data = {};
  if (updates.slug !== undefined) data.slug = updates.slug.toLowerCase();
  if (updates.name !== undefined) data.name = updates.name;
  if (updates.icon !== undefined) data.icon = updates.icon;

  return prisma.cropCategory.update({
    where: { categoryId },
    data,
    select: categorySelect,
  });
}

/**
 * Deletes a crop category when no listings reference it (ADMIN only).
 */
export async function deleteCategory(categoryId) {
  const prisma = getPrisma();

  const existing = await prisma.cropCategory.findUnique({
    where: { categoryId },
    select: { categoryId: true },
  });

  if (!existing) {
    throw new NotFoundError('Crop category not found');
  }

  const linkedListings = await prisma.cropListing.count({
    where: { categoryId },
  });

  if (linkedListings > 0) {
    throw new ConflictError(
      'Cannot delete category while crop listings reference it'
    );
  }

  await prisma.cropCategory.delete({
    where: { categoryId },
  });
}
