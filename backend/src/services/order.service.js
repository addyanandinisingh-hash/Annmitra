import { FulfillmentMethod, OrderStatus } from '../../generated/prisma/enums.ts';
import { getPrisma } from '../lib/prisma.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/appError.js';

const farmerProfileSelect = {
  userId: true,
  pickupEnabled: true,
  pickupLocationName: true,
  pickupAddressLine1: true,
  pickupAddressLine2: true,
  pickupCity: true,
  pickupState: true,
  pickupPostalCode: true,
};

const orderSelect = {
  orderId: true,
  orderNumber: true,
  buyerId: true,
  deliveryRecipientName: true,
  deliveryPhone: true,
  deliveryLine1: true,
  deliveryLine2: true,
  deliveryCity: true,
  deliveryState: true,
  deliveryPostalCode: true,
  placedAt: true,
  farmerOrders: {
    orderBy: { farmerOrderId: 'asc' },
    select: {
      farmerOrderId: true,
      farmerId: true,
      subOrderCode: true,
      currentStatus: true,
      fulfillmentMethod: true,
      pickupLocationNameSnapshot: true,
      pickupAddressLine1Snapshot: true,
      pickupAddressLine2Snapshot: true,
      pickupCitySnapshot: true,
      pickupStateSnapshot: true,
      pickupPostalCodeSnapshot: true,
      estimatedDelivery: true,
      orderItems: {
        orderBy: { orderItemId: 'asc' },
        select: {
          orderItemId: true,
          listingId: true,
          cropNameSnapshot: true,
          unitSnapshot: true,
          unitPriceSnapshot: true,
          quantity: true,
        },
      },
      statusHistory: {
        orderBy: { changedAt: 'asc' },
        select: {
          statusHistoryId: true,
          status: true,
          note: true,
          changedAt: true,
        },
      },
    },
  },
};

const buyerOrderListSelect = {
  orderId: true,
  orderNumber: true,
  placedAt: true,
  deliveryCity: true,
  deliveryState: true,
  farmerOrders: {
    orderBy: { farmerOrderId: 'asc' },
    select: {
      farmerOrderId: true,
      farmerId: true,
      subOrderCode: true,
      currentStatus: true,
      fulfillmentMethod: true,
      orderItems: {
        orderBy: { orderItemId: 'asc' },
        select: {
          listingId: true,
          cropNameSnapshot: true,
          unitSnapshot: true,
          unitPriceSnapshot: true,
          quantity: true,
        },
      },
    },
  },
};

const farmerOrderListSelect = {
  farmerOrderId: true,
  orderId: true,
  farmerId: true,
  subOrderCode: true,
  currentStatus: true,
  fulfillmentMethod: true,
  estimatedDelivery: true,
  updatedAt: true,
  order: {
    select: {
      orderNumber: true,
      placedAt: true,
      deliveryCity: true,
      deliveryState: true,
    },
  },
  orderItems: {
    orderBy: { orderItemId: 'asc' },
    select: {
      listingId: true,
      cropNameSnapshot: true,
      unitSnapshot: true,
      unitPriceSnapshot: true,
      quantity: true,
    },
  },
};

const farmerOrderDetailSelect = {
  farmerOrderId: true,
  orderId: true,
  farmerId: true,
  subOrderCode: true,
  currentStatus: true,
  fulfillmentMethod: true,
  pickupLocationNameSnapshot: true,
  pickupAddressLine1Snapshot: true,
  pickupAddressLine2Snapshot: true,
  pickupCitySnapshot: true,
  pickupStateSnapshot: true,
  pickupPostalCodeSnapshot: true,
  estimatedDelivery: true,
  updatedAt: true,
  order: {
    select: {
      orderId: true,
      orderNumber: true,
      placedAt: true,
      deliveryRecipientName: true,
      deliveryPhone: true,
      deliveryLine1: true,
      deliveryLine2: true,
      deliveryCity: true,
      deliveryState: true,
      deliveryPostalCode: true,
    },
  },
  orderItems: {
    orderBy: { orderItemId: 'asc' },
    select: {
      orderItemId: true,
      listingId: true,
      cropNameSnapshot: true,
      unitSnapshot: true,
      unitPriceSnapshot: true,
      quantity: true,
    },
  },
  statusHistory: {
    orderBy: { changedAt: 'asc' },
    select: {
      statusHistoryId: true,
      status: true,
      note: true,
      changedAt: true,
    },
  },
};

export const ParentOrderStatus = Object.freeze({
  PENDING: 'PENDING',
  PARTIALLY_PROCESSED: 'PARTIALLY_PROCESSED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  REJECTED: 'REJECTED',
  CANCELLED_OR_REJECTED: 'CANCELLED_OR_REJECTED',
});

function makeOrderNumber() {
  return `ANN-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;
}

function formatOrder(order) {
  return {
    ...order,
    derivedStatus: deriveParentOrderStatus(order.farmerOrders),
    farmerOrders: order.farmerOrders.map((farmerOrder) => ({
      ...farmerOrder,
      orderItems: farmerOrder.orderItems.map((item) => ({
        ...item,
        unitPriceSnapshot: Number(item.unitPriceSnapshot),
      })),
    })),
  };
}

/**
 * Deterministically derives the parent status from independently managed suborders.
 * Mixed rejected/active or cancelled/active orders remain PARTIALLY_PROCESSED.
 */
export function deriveParentOrderStatus(farmerOrders = []) {
  const statuses = farmerOrders.map((farmerOrder) => farmerOrder.currentStatus);
  if (statuses.length === 0 || statuses.every((status) => status === OrderStatus.PENDING)) {
    return ParentOrderStatus.PENDING;
  }
  if (statuses.every((status) => status === OrderStatus.DELIVERED)) {
    return ParentOrderStatus.COMPLETED;
  }
  if (statuses.every((status) => status === OrderStatus.CANCELLED)) {
    return ParentOrderStatus.CANCELLED;
  }
  if (statuses.every((status) => status === OrderStatus.REJECTED)) {
    return ParentOrderStatus.REJECTED;
  }
  if (
    statuses.every(
      (status) => status === OrderStatus.CANCELLED || status === OrderStatus.REJECTED
    )
  ) {
    return ParentOrderStatus.CANCELLED_OR_REJECTED;
  }
  return ParentOrderStatus.PARTIALLY_PROCESSED;
}

function formatItems(items = []) {
  return items.map((item) => ({
    ...item,
    unitPriceSnapshot: Number(item.unitPriceSnapshot),
  }));
}

function formatBuyerOrderListItem(order) {
  return {
    ...order,
    derivedStatus: deriveParentOrderStatus(order.farmerOrders),
    farmerOrders: order.farmerOrders.map((farmerOrder) => ({
      ...farmerOrder,
      orderItems: formatItems(farmerOrder.orderItems),
    })),
  };
}

function formatFarmerOrder(farmerOrder) {
  return {
    ...farmerOrder,
    orderItems: formatItems(farmerOrder.orderItems),
  };
}

function pagination(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

const MAX_TRANSACTION_RETRIES = 3;

function isTransientTransactionConflict(error) {
  return error?.code === 'P2034';
}

async function runTransactionWithRetry(prisma, callback) {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt += 1) {
    try {
      return await prisma.$transaction(callback);
    } catch (error) {
      if (!isTransientTransactionConflict(error) || attempt === MAX_TRANSACTION_RETRIES) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 20 * attempt));
    }
  }
  throw new ConflictError('Transaction could not be completed safely');
}

const validFarmerTransitions = Object.freeze({
  [OrderStatus.PENDING]: new Set([OrderStatus.ACCEPTED, OrderStatus.REJECTED]),
  [OrderStatus.ACCEPTED]: new Set([OrderStatus.DISPATCHED, OrderStatus.REJECTED]),
  [OrderStatus.DISPATCHED]: new Set([OrderStatus.DELIVERED]),
  [OrderStatus.DELIVERED]: new Set(),
  [OrderStatus.REJECTED]: new Set(),
  [OrderStatus.CANCELLED]: new Set(),
});

function assertFarmerTransition(currentStatus, nextStatus) {
  if (!validFarmerTransitions[currentStatus]?.has(nextStatus)) {
    throw new ConflictError(
      `Invalid order status transition from ${currentStatus} to ${nextStatus}`
    );
  }
}

async function restoreStock(tx, farmerOrderId) {
  const items = await tx.orderItem.findMany({
    where: { farmerOrderId },
    orderBy: { listingId: 'asc' },
    select: { listingId: true, quantity: true },
  });

  for (const item of items) {
    const restored = await tx.cropListing.updateMany({
      where: { listingId: item.listingId },
      data: { availableQty: { increment: item.quantity } },
    });
    if (restored.count !== 1) {
      throw new ConflictError('Unable to restore stock for one or more order items');
    }
  }
}

async function getFarmerOrderForUpdate(tx, farmerId, farmerOrderId) {
  const farmerOrder = await tx.farmerOrder.findFirst({
    where: { farmerOrderId, farmerId },
    select: {
      farmerOrderId: true,
      currentStatus: true,
      orderItems: { select: { listingId: true, quantity: true } },
    },
  });
  if (!farmerOrder) {
    throw new NotFoundError('Farmer order not found');
  }
  return farmerOrder;
}

function pickupSnapshot(farmer) {
  if (!farmer.pickupEnabled) {
    throw new BadRequestError(
      'Pickup is not available for one or more farmers in this order'
    );
  }

  const requiredFields = [
    farmer.pickupLocationName,
    farmer.pickupAddressLine1,
    farmer.pickupCity,
    farmer.pickupState,
    farmer.pickupPostalCode,
  ];
  if (requiredFields.some((value) => !value)) {
    throw new BadRequestError('Pickup details are incomplete for one or more farmers');
  }

  return {
    pickupLocationNameSnapshot: farmer.pickupLocationName,
    pickupAddressLine1Snapshot: farmer.pickupAddressLine1,
    pickupAddressLine2Snapshot: farmer.pickupAddressLine2 ?? null,
    pickupCitySnapshot: farmer.pickupCity,
    pickupStateSnapshot: farmer.pickupState,
    pickupPostalCodeSnapshot: farmer.pickupPostalCode,
  };
}

/**
 * Places one buyer order and atomically creates one farmer suborder per farmer.
 * Stock is decremented with a guarded update so concurrent checkouts cannot oversell.
 */
export async function placeOrder(buyerId, { items, fulfillmentMethod, deliveryAddress }) {
  const prisma = getPrisma();

  const order = await runTransactionWithRetry(prisma, async (tx) => {
    const buyerProfile = await tx.buyerProfile.findUnique({
      where: { userId: buyerId },
      select: { userId: true },
    });
    if (!buyerProfile) {
      throw new BadRequestError('Please complete your buyer profile before checkout');
    }

    const groupedItems = new Map();

    const sortedItems = [...items].sort((left, right) => left.listingId - right.listingId);
    for (const item of sortedItems) {
      const listing = await tx.cropListing.findUnique({
        where: { listingId: item.listingId },
        select: {
          listingId: true,
          farmerId: true,
          cropName: true,
          unit: true,
          pricePerUnit: true,
          minOrderQty: true,
          availableQty: true,
          isActive: true,
          farmer: { select: farmerProfileSelect },
        },
      });

      if (!listing) {
        throw new NotFoundError(`Crop listing ${item.listingId} was not found`);
      }
      if (!listing.isActive || listing.availableQty <= 0) {
        throw new ConflictError(`Crop listing ${item.listingId} is unavailable`);
      }
      if (item.quantity < listing.minOrderQty) {
        throw new BadRequestError(
          `Quantity for listing ${item.listingId} must be at least ${listing.minOrderQty}`
        );
      }
      if (item.quantity > listing.availableQty) {
        throw new ConflictError(`Insufficient stock for crop listing ${item.listingId}`);
      }

      const stockUpdate = await tx.cropListing.updateMany({
        where: {
          listingId: item.listingId,
          isActive: true,
          availableQty: { gte: item.quantity },
        },
        data: { availableQty: { decrement: item.quantity } },
      });
      if (stockUpdate.count !== 1) {
        throw new ConflictError(`Insufficient stock for crop listing ${item.listingId}`);
      }

      const orderItem = {
        listingId: listing.listingId,
        farmerId: listing.farmerId,
        cropNameSnapshot: listing.cropName,
        unitSnapshot: listing.unit,
        unitPriceSnapshot: listing.pricePerUnit,
        quantity: item.quantity,
        farmer: listing.farmer,
      };
      if (!groupedItems.has(listing.farmerId)) groupedItems.set(listing.farmerId, []);
      groupedItems.get(listing.farmerId).push(orderItem);
    }

    const address = fulfillmentMethod === FulfillmentMethod.DELIVERY ? deliveryAddress : null;
    const createdOrder = await tx.order.create({
      data: {
        orderNumber: makeOrderNumber(),
        buyerId,
        deliveryRecipientName: address?.recipientName ?? null,
        deliveryPhone: address?.recipientPhone ?? null,
        deliveryLine1: address?.addressLine1 ?? null,
        deliveryLine2: address?.addressLine2 ?? null,
        deliveryCity: address?.city ?? null,
        deliveryState: address?.state ?? null,
        deliveryPostalCode: address?.postalCode ?? null,
      },
      select: { orderId: true },
    });

    for (const [farmerId, farmerItems] of groupedItems) {
      const farmer = farmerItems[0].farmer;
      const pickup = fulfillmentMethod === FulfillmentMethod.PICKUP
        ? pickupSnapshot(farmer)
        : {
            pickupLocationNameSnapshot: null,
            pickupAddressLine1Snapshot: null,
            pickupAddressLine2Snapshot: null,
            pickupCitySnapshot: null,
            pickupStateSnapshot: null,
            pickupPostalCodeSnapshot: null,
          };

      const farmerOrder = await tx.farmerOrder.create({
        data: {
          orderId: createdOrder.orderId,
          farmerId,
          subOrderCode: `${createdOrder.orderId}-${farmerId}-${Date.now().toString(36)}`,
          fulfillmentMethod,
          ...pickup,
          orderItems: {
            create: farmerItems.map((item) => ({
              listingId: item.listingId,
              cropNameSnapshot: item.cropNameSnapshot,
              unitSnapshot: item.unitSnapshot,
              unitPriceSnapshot: item.unitPriceSnapshot,
              quantity: item.quantity,
            })),
          },
        },
        select: { farmerOrderId: true },
      });

      await tx.orderStatusHistory.create({
        data: {
          farmerOrderId: farmerOrder.farmerOrderId,
          status: OrderStatus.PENDING,
          changedByUserId: buyerId,
          note: 'Order placed',
        },
      });
    }

    return tx.order.findUniqueOrThrow({
      where: { orderId: createdOrder.orderId },
      select: orderSelect,
    });
  });

  return formatOrder(order);
}

export async function listBuyerOrders(buyerId, { page, limit }) {
  const prisma = getPrisma();
  const skip = (page - 1) * limit;
  const where = { buyerId };
  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: [{ placedAt: 'desc' }, { orderId: 'desc' }],
      skip,
      take: limit,
      select: buyerOrderListSelect,
    }),
  ]);

  return {
    orders: orders.map(formatBuyerOrderListItem),
    pagination: pagination(page, limit, total),
  };
}

export async function getBuyerOrder(buyerId, orderId) {
  const prisma = getPrisma();
  const order = await prisma.order.findFirst({
    where: { orderId, buyerId },
    select: orderSelect,
  });
  if (!order) {
    throw new NotFoundError('Order not found');
  }
  return formatOrder(order);
}

export async function listFarmerOrders(farmerId, { page, limit, status }) {
  const prisma = getPrisma();
  const skip = (page - 1) * limit;
  const where = {
    farmerId,
    ...(status ? { currentStatus: status } : {}),
  };
  const [total, farmerOrders] = await Promise.all([
    prisma.farmerOrder.count({ where }),
    prisma.farmerOrder.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { farmerOrderId: 'desc' }],
      skip,
      take: limit,
      select: farmerOrderListSelect,
    }),
  ]);

  return {
    farmerOrders: farmerOrders.map(formatFarmerOrder),
    pagination: pagination(page, limit, total),
  };
}

export async function getFarmerOrder(farmerId, farmerOrderId) {
  const prisma = getPrisma();
  const farmerOrder = await prisma.farmerOrder.findFirst({
    where: { farmerOrderId, farmerId },
    select: farmerOrderDetailSelect,
  });
  if (!farmerOrder) {
    throw new NotFoundError('Farmer order not found');
  }
  return formatFarmerOrder(farmerOrder);
}

export async function updateFarmerOrderStatus(
  farmerId,
  farmerOrderId,
  { status, note }
) {
  const prisma = getPrisma();
  const farmerOrder = await runTransactionWithRetry(prisma, async (tx) => {
    const existing = await getFarmerOrderForUpdate(tx, farmerId, farmerOrderId);
    assertFarmerTransition(existing.currentStatus, status);

    const updated = await tx.farmerOrder.updateMany({
      where: {
        farmerOrderId,
        farmerId,
        currentStatus: existing.currentStatus,
      },
      data: { currentStatus: status },
    });
    if (updated.count !== 1) {
      throw new ConflictError('Order status changed before this update completed');
    }

    if (status === OrderStatus.REJECTED) {
      await restoreStock(tx, farmerOrderId);
    }

    await tx.orderStatusHistory.create({
      data: {
        farmerOrderId,
        status,
        changedByUserId: farmerId,
        note: note ?? null,
      },
    });

    return tx.farmerOrder.findUniqueOrThrow({
      where: { farmerOrderId },
      select: farmerOrderDetailSelect,
    });
  });

  return formatFarmerOrder(farmerOrder);
}

export async function cancelBuyerOrder(buyerId, orderId, note) {
  const prisma = getPrisma();
  const order = await runTransactionWithRetry(prisma, async (tx) => {
    const existing = await tx.order.findFirst({
      where: { orderId, buyerId },
      select: {
        orderId: true,
        farmerOrders: {
          select: { farmerOrderId: true, currentStatus: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundError('Order not found');
    }
    const pendingFarmerOrders = existing.farmerOrders.filter(
      (farmerOrder) => farmerOrder.currentStatus === OrderStatus.PENDING
    );
    if (pendingFarmerOrders.length === 0) {
      throw new ConflictError('This order is no longer eligible for cancellation');
    }

    for (const farmerOrder of pendingFarmerOrders) {
      const updated = await tx.farmerOrder.updateMany({
        where: {
          farmerOrderId: farmerOrder.farmerOrderId,
          orderId,
          currentStatus: OrderStatus.PENDING,
        },
        data: { currentStatus: OrderStatus.CANCELLED },
      });
      if (updated.count !== 1) {
        throw new ConflictError('Order status changed before cancellation completed');
      }

      await restoreStock(tx, farmerOrder.farmerOrderId);
      await tx.orderStatusHistory.create({
        data: {
          farmerOrderId: farmerOrder.farmerOrderId,
          status: OrderStatus.CANCELLED,
          changedByUserId: buyerId,
          note: note ?? 'Order cancelled by buyer',
        },
      });
    }

    return tx.order.findUniqueOrThrow({
      where: { orderId },
      select: orderSelect,
    });
  });

  return formatOrder(order);
}

export async function cancelBuyerSuborder(buyerId, orderId, farmerOrderId, note) {
  const prisma = getPrisma();
  const order = await runTransactionWithRetry(prisma, async (tx) => {
    const farmerOrder = await tx.farmerOrder.findFirst({
      where: {
        farmerOrderId,
        orderId,
      },
      select: {
        farmerOrderId: true,
        currentStatus: true,
        order: { select: { buyerId: true } },
      },
    });
    if (!farmerOrder || farmerOrder.order.buyerId !== buyerId) {
      throw new NotFoundError('Farmer order not found');
    }
    if (farmerOrder.currentStatus !== OrderStatus.PENDING) {
      throw new ConflictError('This farmer order is no longer eligible for cancellation');
    }

    const updated = await tx.farmerOrder.updateMany({
      where: {
        farmerOrderId,
        orderId,
        currentStatus: OrderStatus.PENDING,
      },
      data: { currentStatus: OrderStatus.CANCELLED },
    });
    if (updated.count !== 1) {
      throw new ConflictError('Farmer order status changed before cancellation completed');
    }

    await restoreStock(tx, farmerOrderId);
    await tx.orderStatusHistory.create({
      data: {
        farmerOrderId,
        status: OrderStatus.CANCELLED,
        changedByUserId: buyerId,
        note: note ?? 'Farmer order cancelled by buyer',
      },
    });

    return tx.order.findUniqueOrThrow({
      where: { orderId },
      select: orderSelect,
    });
  });

  return formatOrder(order);
}
