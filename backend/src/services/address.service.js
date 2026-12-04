import { getPrisma } from '../lib/prisma.js';
import { ForbiddenError, NotFoundError } from '../utils/appError.js';

const addressSelect = {
  addressId: true,
  userId: true,
  label: true,
  recipientName: true,
  recipientPhone: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  isDefault: true,
};

async function findOwnedAddressOrThrow(db, addressId, userId) {
  const address = await db.address.findUnique({
    where: { addressId },
    select: addressSelect,
  });

  if (!address) {
    throw new NotFoundError('Address not found');
  }

  if (address.userId !== userId) {
    throw new ForbiddenError('You do not have permission to access this address');
  }

  return address;
}

/**
 * Lists all addresses belonging to the authenticated user, default first.
 */
export async function listUserAddresses(userId) {
  const prisma = getPrisma();

  return prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { addressId: 'asc' }],
    select: addressSelect,
  });
}

/**
 * Retrieves a single address owned by the authenticated user.
 */
export async function getUserAddressById(userId, addressId) {
  const prisma = getPrisma();
  return findOwnedAddressOrThrow(prisma, addressId, userId);
}

/**
 * Creates a new address for the authenticated user, maintaining single-default uniqueness.
 */
export async function createAddress(userId, payload) {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({
      where: { userId },
    });

    const shouldBeDefault =
      payload.isDefault !== undefined ? payload.isDefault : existingCount === 0;

    if (shouldBeDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        userId,
        label: payload.label,
        recipientName: payload.recipientName,
        recipientPhone: payload.recipientPhone,
        addressLine1: payload.addressLine1,
        addressLine2: payload.addressLine2 ?? null,
        city: payload.city,
        state: payload.state,
        postalCode: payload.postalCode,
        isDefault: shouldBeDefault,
      },
      select: addressSelect,
    });
  });
}

/**
 * Updates an address owned by the authenticated user.
 */
export async function updateAddress(userId, addressId, updates) {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await findOwnedAddressOrThrow(tx, addressId, userId);

    if (updates.isDefault === true) {
      await tx.address.updateMany({
        where: { userId, isDefault: true, addressId: { not: addressId } },
        data: { isDefault: false },
      });
    }

    const data = {};
    for (const field of [
      'label',
      'recipientName',
      'recipientPhone',
      'addressLine1',
      'addressLine2',
      'city',
      'state',
      'postalCode',
      'isDefault',
    ]) {
      if (updates[field] !== undefined) {
        data[field] = updates[field];
      }
    }

    return tx.address.update({
      where: { addressId },
      data,
      select: addressSelect,
    });
  });
}

/**
 * Marks an address owned by the authenticated user as their default address.
 */
export async function setDefaultAddress(userId, addressId) {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await findOwnedAddressOrThrow(tx, addressId, userId);

    await tx.address.updateMany({
      where: { userId, isDefault: true, addressId: { not: addressId } },
      data: { isDefault: false },
    });

    return tx.address.update({
      where: { addressId },
      data: { isDefault: true },
      select: addressSelect,
    });
  });
}

/**
 * Deletes an address owned by the authenticated user and promotes another if it was default.
 */
export async function deleteAddress(userId, addressId) {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await findOwnedAddressOrThrow(tx, addressId, userId);

    await tx.address.delete({
      where: { addressId },
    });

    if (existing.isDefault) {
      const nextAddress = await tx.address.findFirst({
        where: { userId },
        orderBy: { addressId: 'asc' },
        select: { addressId: true },
      });

      if (nextAddress) {
        await tx.address.update({
          where: { addressId: nextAddress.addressId },
          data: { isDefault: true },
        });
      }
    }
  });
}
