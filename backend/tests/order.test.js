import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { disconnectPrisma, getPrisma } from '../src/lib/prisma.js';

const TEST_RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const createdUserIds = [];
const createdCategoryIds = [];
const createdListingIds = [];
const createdOrderIds = [];
let categorySequence = 0;
let originalJwtSecret;
let originalSaltRounds;

function makeTestEmail(prefix) {
  return `${prefix}.${TEST_RUN_ID}@annmitra.test`;
}

function extractCookieHeader(res, cookieName = 'annmitra_token') {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
  const match = setCookies.find((entry) => entry.startsWith(`${cookieName}=`));
  assert.ok(match, `Expected Set-Cookie header for ${cookieName}`);
  return match.split(';')[0];
}

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

async function registerAndLogin(baseUrl, { name, prefix, role }) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      email: makeTestEmail(prefix),
      password: 'Password123!',
      role,
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 201);
  createdUserIds.push(body.data.user.userId);
  return { user: body.data.user, cookie: extractCookieHeader(res) };
}

async function createFarmer(baseUrl, prefix) {
  const farmer = await registerAndLogin(baseUrl, {
    name: `${prefix} Farmer`,
    prefix,
    role: 'FARMER',
  });
  const profileRes = await fetch(`${baseUrl}/api/users/farmer-profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: farmer.cookie },
    body: JSON.stringify({
      farmName: `${prefix} Farm`,
      farmLocation: `${prefix} Location`,
      mandiRegion: `${prefix} Mandi`,
    }),
  });
  assert.equal(profileRes.status, 200);
  return farmer;
}

async function createBuyer(baseUrl, prefix) {
  const buyer = await registerAndLogin(baseUrl, {
    name: `${prefix} Buyer`,
    prefix,
    role: 'BUYER',
  });
  const profileRes = await fetch(`${baseUrl}/api/users/buyer-profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
    body: JSON.stringify({ buyerType: 'HOUSEHOLD', preferredLocation: 'Pune' }),
  });
  assert.equal(profileRes.status, 200);
  return buyer;
}

async function createListing(farmerId, categoryId, suffix, overrides = {}) {
  const prisma = getPrisma();
  const listing = await prisma.cropListing.create({
    data: {
      farmerId,
      categoryId,
      cropName: `${suffix} Crop`,
      description: 'Fresh crop prepared for checkout integration tests.',
      pricePerUnit: overrides.pricePerUnit ?? 25,
      unit: overrides.unit ?? 'KG',
      minOrderQty: overrides.minOrderQty ?? 5,
      availableQty: overrides.availableQty ?? 100,
      harvestDate: new Date('2026-11-20T00:00:00.000Z'),
      isActive: overrides.isActive ?? true,
    },
  });
  createdListingIds.push(listing.listingId);
  return listing;
}

async function createCategory() {
  const prisma = getPrisma();
  categorySequence += 1;
  const categorySuffix = `${TEST_RUN_ID}-${categorySequence}`;
  const category = await prisma.cropCategory.create({
    data: {
      slug: `checkout-${categorySuffix}`,
      name: `Checkout ${categorySuffix}`,
      icon: '🌾',
    },
  });
  createdCategoryIds.push(category.categoryId);
  return category;
}

const deliveryAddress = {
  recipientName: 'Checkout Buyer',
  recipientPhone: '+91 9876543210',
  addressLine1: '12 Market Road',
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
};

before(() => {
  originalJwtSecret = process.env.JWT_SECRET;
  originalSaltRounds = process.env.BCRYPT_SALT_ROUNDS;
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'annmitra-test-jwt-secret-key-min-32-chars';
  process.env.BCRYPT_SALT_ROUNDS = '10';
});

after(async () => {
  try {
    // Order status history is intentionally append-only, so committed checkout
    // fixtures cannot be deleted without bypassing a production integrity trigger.
    // Each test run uses unique identifiers and leaves its committed fixtures intact.
  } finally {
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
    if (originalSaltRounds === undefined) delete process.env.BCRYPT_SALT_ROUNDS;
    else process.env.BCRYPT_SALT_ROUNDS = originalSaltRounds;
    await disconnectPrisma();
  }
});

test('buyer checkout creates a single farmer order and decrements stock', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer = await createFarmer(baseUrl, 'single-farmer');
    const buyer = await createBuyer(baseUrl, 'single-buyer');
    const category = await createCategory();
    const listing = await createListing(farmer.user.userId, category.categoryId, 'Single');

    const response = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [{ listingId: listing.listingId, quantity: 20 }],
        fulfillmentMethod: 'delivery',
        deliveryAddress,
      }),
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    const order = body.data.order;
    createdOrderIds.push(order.orderId);
    assert.equal(order.buyerId, buyer.user.userId);
    assert.equal(order.farmerOrders.length, 1);
    assert.equal(order.farmerOrders[0].orderItems[0].quantity, 20);
    assert.equal(order.farmerOrders[0].orderItems[0].cropNameSnapshot, listing.cropName);
    assert.equal(order.farmerOrders[0].statusHistory[0].status, 'PENDING');
    assert.equal(order.deliveryCity, deliveryAddress.city);

    const stored = await getPrisma().cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(stored.availableQty, 80);
  });
});

test('checkout groups items from multiple farmers into suborders', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer1 = await createFarmer(baseUrl, 'multi-farmer-one');
    const farmer2 = await createFarmer(baseUrl, 'multi-farmer-two');
    const buyer = await createBuyer(baseUrl, 'multi-buyer');
    const category = await createCategory();
    const listing1 = await createListing(farmer1.user.userId, category.categoryId, 'Multi One');
    const listing2 = await createListing(farmer2.user.userId, category.categoryId, 'Multi Two');

    const response = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [
          { listingId: listing1.listingId, quantity: 10 },
          { listingId: listing2.listingId, quantity: 15 },
        ],
        fulfillmentMethod: 'DELIVERY',
        deliveryAddress,
      }),
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    createdOrderIds.push(body.data.order.orderId);
    assert.equal(body.data.order.farmerOrders.length, 2);
    assert.deepEqual(
      body.data.order.farmerOrders.map((entry) => entry.farmerId).sort((a, b) => a - b),
      [farmer1.user.userId, farmer2.user.userId].sort((a, b) => a - b)
    );
  });
});

test('checkout validates authorization, listing availability, stock, and minimum quantity', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer = await createFarmer(baseUrl, 'validation-farmer');
    const buyer = await createBuyer(baseUrl, 'validation-buyer');
    const category = await createCategory();
    const listing = await createListing(farmer.user.userId, category.categoryId, 'Validation', {
      minOrderQty: 10,
      availableQty: 20,
    });
    const inactive = await createListing(farmer.user.userId, category.categoryId, 'Inactive', {
      isActive: false,
    });

    assert.equal((await fetch(`${baseUrl}/api/orders`, { method: 'POST' })).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: farmer.cookie },
          body: JSON.stringify({ items: [], fulfillmentMethod: 'DELIVERY', deliveryAddress }),
        })
      ).status,
      403
    );

    const belowMinimum = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [{ listingId: listing.listingId, quantity: 5 }],
        fulfillmentMethod: 'DELIVERY',
        deliveryAddress,
      }),
    });
    assert.equal(belowMinimum.status, 400);

    const tooMuch = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [{ listingId: listing.listingId, quantity: 21 }],
        fulfillmentMethod: 'DELIVERY',
        deliveryAddress,
      }),
    });
    assert.equal(tooMuch.status, 409);

    const unavailable = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [{ listingId: inactive.listingId, quantity: 5 }],
        fulfillmentMethod: 'DELIVERY',
        deliveryAddress,
      }),
    });
    assert.equal(unavailable.status, 409);
  });
});

test('checkout validates delivery and pickup details and snapshots pickup data', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer = await createFarmer(baseUrl, 'pickup-farmer');
    const buyer = await createBuyer(baseUrl, 'pickup-buyer');
    const category = await createCategory();
    const listing = await createListing(farmer.user.userId, category.categoryId, 'Pickup');

    const missingDeliveryAddress = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [{ listingId: listing.listingId, quantity: 5 }],
        fulfillmentMethod: 'DELIVERY',
      }),
    });
    assert.equal(missingDeliveryAddress.status, 400);

    const pickupBeforeSetup = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [{ listingId: listing.listingId, quantity: 5 }],
        fulfillmentMethod: 'PICKUP',
      }),
    });
    assert.equal(pickupBeforeSetup.status, 400);

    await getPrisma().farmerProfile.update({
      where: { userId: farmer.user.userId },
      data: {
        pickupEnabled: true,
        pickupLocationName: 'Pickup Gate',
        pickupAddressLine1: '99 Farm Road',
        pickupCity: 'Nashik',
        pickupState: 'Maharashtra',
        pickupPostalCode: '422001',
      },
    });

    const pickup = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [{ listingId: listing.listingId, quantity: 5 }],
        fulfillmentMethod: 'PICKUP',
      }),
    });
    const pickupBody = await pickup.json();
    assert.equal(pickup.status, 201);
    createdOrderIds.push(pickupBody.data.order.orderId);
    const suborder = pickupBody.data.order.farmerOrders[0];
    assert.equal(suborder.fulfillmentMethod, 'PICKUP');
    assert.equal(suborder.pickupLocationNameSnapshot, 'Pickup Gate');
    assert.equal(pickupBody.data.order.deliveryRecipientName, null);
  });
});

test('checkout rolls back stock and order creation when a later item fails', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer = await createFarmer(baseUrl, 'rollback-farmer');
    const buyer = await createBuyer(baseUrl, 'rollback-buyer');
    const category = await createCategory();
    const valid = await createListing(farmer.user.userId, category.categoryId, 'Rollback Valid', {
      availableQty: 50,
    });
    const limited = await createListing(farmer.user.userId, category.categoryId, 'Rollback Limited', {
      availableQty: 5,
    });
    const beforeOrders = await getPrisma().order.count({ where: { buyerId: buyer.user.userId } });

    const response = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        items: [
          { listingId: valid.listingId, quantity: 10 },
          { listingId: limited.listingId, quantity: 10 },
        ],
        fulfillmentMethod: 'DELIVERY',
        deliveryAddress,
      }),
    });
    assert.equal(response.status, 409);

    const [storedValid, storedLimited, afterOrders] = await Promise.all([
      getPrisma().cropListing.findUnique({
        where: { listingId: valid.listingId },
        select: { availableQty: true },
      }),
      getPrisma().cropListing.findUnique({
        where: { listingId: limited.listingId },
        select: { availableQty: true },
      }),
      getPrisma().order.count({ where: { buyerId: buyer.user.userId } }),
    ]);
    assert.equal(storedValid.availableQty, 50);
    assert.equal(storedLimited.availableQty, 5);
    assert.equal(afterOrders, beforeOrders);
  });
});

test('concurrent checkouts cannot oversell the same listing', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer = await createFarmer(baseUrl, 'concurrency-farmer');
    const buyer1 = await createBuyer(baseUrl, 'concurrency-buyer-one');
    const buyer2 = await createBuyer(baseUrl, 'concurrency-buyer-two');
    const category = await createCategory();
    const listing = await createListing(
      farmer.user.userId,
      category.categoryId,
      'Concurrency',
      { availableQty: 15, minOrderQty: 1 }
    );

    const request = (cookie) =>
      fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          items: [{ listingId: listing.listingId, quantity: 10 }],
          fulfillmentMethod: 'DELIVERY',
          deliveryAddress,
        }),
      });

    const responses = await Promise.all([request(buyer1.cookie), request(buyer2.cookie)]);
    const statuses = responses.map((response) => response.status).sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);
    for (const response of responses) {
      if (response.status === 201) {
        createdOrderIds.push((await response.json()).data.order.orderId);
      }
    }

    const stored = await getPrisma().cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(stored.availableQty, 5);
  });
});
