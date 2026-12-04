import { getPrisma } from '../lib/prisma.js';
import { ConflictError, NotFoundError } from '../utils/appError.js';
import { sanitizeUser } from './auth.service.js';

const farmerProfileSelect = {
  userId: true,
  farmName: true,
  farmLocation: true,
  mandiRegion: true,
  isVerified: true,
  verifiedAt: true,
};

const buyerProfileSelect = {
  userId: true,
  buyerType: true,
  businessName: true,
  preferredLocation: true,
};

const fullUserProfileSelect = {
  userId: true,
  fullName: true,
  email: true,
  phone: true,
  isActive: true,
  createdAt: true,
  userRoles: {
    select: {
      role: {
        select: {
          roleName: true,
        },
      },
    },
  },
  farmerProfile: {
    select: farmerProfileSelect,
  },
  buyerProfile: {
    select: buyerProfileSelect,
  },
};

export function sanitizeUserProfile(user) {
  return {
    ...sanitizeUser(user),
    farmerProfile: user.farmerProfile ?? null,
    buyerProfile: user.buyerProfile ?? null,
  };
}

/**
 * Retrieves the authenticated user's profile along with role-specific profiles.
 */
export async function getUserProfile(userId) {
  const prisma = getPrisma();

  const user = await prisma.user.findUnique({
    where: { userId },
    select: fullUserProfileSelect,
  });

  if (!user) {
    throw new NotFoundError('User profile not found');
  }

  return sanitizeUserProfile(user);
}

/**
 * Updates the authenticated user's own basic profile fields (fullName, phone).
 */
export async function updateUserProfile(userId, { name, phone }) {
  const prisma = getPrisma();

  if (phone !== undefined && phone !== null) {
    const existingPhoneUser = await prisma.user.findUnique({
      where: { phone },
      select: { userId: true },
    });

    if (existingPhoneUser && existingPhoneUser.userId !== userId) {
      throw new ConflictError('This phone number is already associated with another account');
    }
  }

  const updateData = {};
  if (name !== undefined) {
    updateData.fullName = name;
  }
  if (phone !== undefined) {
    updateData.phone = phone;
  }

  const updated = await prisma.user.update({
    where: { userId },
    data: updateData,
    select: fullUserProfileSelect,
  });

  return sanitizeUserProfile(updated);
}

/**
 * Retrieves the authenticated farmer's profile.
 */
export async function getFarmerProfile(userId) {
  const prisma = getPrisma();

  const profile = await prisma.farmerProfile.findUnique({
    where: { userId },
    select: farmerProfileSelect,
  });

  if (!profile) {
    throw new NotFoundError('Farmer profile not found');
  }

  return profile;
}

/**
 * Creates or updates the authenticated farmer's profile (admin verification fields are protected).
 */
export async function upsertFarmerProfile(userId, { farmName, farmLocation, mandiRegion }) {
  const prisma = getPrisma();

  return prisma.farmerProfile.upsert({
    where: { userId },
    create: {
      userId,
      farmName,
      farmLocation,
      mandiRegion,
    },
    update: {
      farmName,
      farmLocation,
      mandiRegion,
    },
    select: farmerProfileSelect,
  });
}

/**
 * Partially updates an existing farmer profile owned by the authenticated user.
 */
export async function updateFarmerProfile(userId, updates) {
  const prisma = getPrisma();

  const existing = await prisma.farmerProfile.findUnique({
    where: { userId },
    select: { userId: true },
  });

  if (!existing) {
    throw new NotFoundError('Farmer profile not found');
  }

  const data = {};
  if (updates.farmName !== undefined) data.farmName = updates.farmName;
  if (updates.farmLocation !== undefined) data.farmLocation = updates.farmLocation;
  if (updates.mandiRegion !== undefined) data.mandiRegion = updates.mandiRegion;

  return prisma.farmerProfile.update({
    where: { userId },
    data,
    select: farmerProfileSelect,
  });
}

/**
 * Retrieves the authenticated buyer's profile.
 */
export async function getBuyerProfile(userId) {
  const prisma = getPrisma();

  const profile = await prisma.buyerProfile.findUnique({
    where: { userId },
    select: buyerProfileSelect,
  });

  if (!profile) {
    throw new NotFoundError('Buyer profile not found');
  }

  return profile;
}

/**
 * Creates or updates the authenticated buyer's profile.
 */
export async function upsertBuyerProfile(
  userId,
  { buyerType, businessName, preferredLocation }
) {
  const prisma = getPrisma();

  const normalizedBusinessName = businessName === undefined ? null : businessName;

  return prisma.buyerProfile.upsert({
    where: { userId },
    create: {
      userId,
      buyerType,
      businessName: normalizedBusinessName,
      preferredLocation,
    },
    update: {
      buyerType,
      ...(businessName !== undefined ? { businessName } : {}),
      preferredLocation,
    },
    select: buyerProfileSelect,
  });
}

/**
 * Partially updates an existing buyer profile owned by the authenticated user.
 */
export async function updateBuyerProfile(userId, updates) {
  const prisma = getPrisma();

  const existing = await prisma.buyerProfile.findUnique({
    where: { userId },
    select: { userId: true },
  });

  if (!existing) {
    throw new NotFoundError('Buyer profile not found');
  }

  const data = {};
  if (updates.buyerType !== undefined) data.buyerType = updates.buyerType;
  if (updates.businessName !== undefined) data.businessName = updates.businessName;
  if (updates.preferredLocation !== undefined) {
    data.preferredLocation = updates.preferredLocation;
  }

  return prisma.buyerProfile.update({
    where: { userId },
    data,
    select: buyerProfileSelect,
  });
}
