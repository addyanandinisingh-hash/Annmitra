import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { disconnectPrisma, getPrisma } from '../src/lib/prisma.js';

const TEST_RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
let originalJwtSecret;
let originalSaltRounds;

function email(prefix) {
  return `${prefix}.${TEST_RUN_ID}@annmitra.test`;
}

function cookieFrom(response) {
  const cookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);
  const match = cookies.find((value) => value.startsWith('annmitra_token='));
  assert.ok(match);
  return match.split(';')[0];
}

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function register(baseUrl, prefix, role) {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `${prefix} User`,
      email: email(prefix),
      password: 'Password123!',
      role,
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  return { user: body.data.user, cookie: cookieFrom(response) };
}

async function setupFarmer(baseUrl, prefix) {
  const farmer = await register(baseUrl, prefix, 'FARMER');
  const response = await fetch(`${baseUrl}/api/users/farmer-profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: farmer.cookie },
    body: JSON.stringify({
      farmName: `${prefix} Farm`,
      farmLocation: `${prefix} Location`,
      mandiRegion: `${prefix} Mandi`,
    }),
  });
  assert.equal(response.status, 200);
  return farmer;
}

async function setupBuyer(baseUrl, prefix) {
  const buyer = await register(baseUrl, prefix, 'BUYER');
  const response = await fetch(`${baseUrl}/api/users/buyer-profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
    body: JSON.stringify({ buyerType: 'HOUSEHOLD', preferredLocation: 'Pune' }),
  });
  assert.equal(response.status, 200);
  return buyer;
}

function assertNoSensitiveFields(value) {
  const text = JSON.stringify(value);
  assert.equal(text.includes('passwordHash'), false);
  assert.equal(text.includes('password'), false);
  assert.equal(text.includes('jwt'), false);
  assert.equal(text.includes('token'), false);
  assert.equal(text.includes('email'), false);
}

before(() => {
  originalJwtSecret = process.env.JWT_SECRET;
  originalSaltRounds = process.env.BCRYPT_SALT_ROUNDS;
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'annmitra-test-jwt-secret-key-min-32-chars';
  process.env.BCRYPT_SALT_ROUNDS = '10';
});

after(async () => {
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  if (originalSaltRounds === undefined) delete process.env.BCRYPT_SALT_ROUNDS;
  else process.env.BCRYPT_SALT_ROUNDS = originalSaltRounds;
  await disconnectPrisma();
});

test('buyer and farmer order retrieval is paginated, ownership-scoped, and safe', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer1 = await setupFarmer(baseUrl, 'retrieve-farmer-one');
    const farmer2 = await setupFarmer(baseUrl, 'retrieve-farmer-two');
    const buyer1 = await setupBuyer(baseUrl, 'retrieve-buyer-one');
    const buyer2 = await setupBuyer(baseUrl, 'retrieve-buyer-two');
    const prisma = getPrisma();

    const category = await prisma.cropCategory.create({
      data: {
        slug: `retrieve-${TEST_RUN_ID}`,
        name: `Retrieve ${TEST_RUN_ID}`,
        icon: '🌾',
      },
    });
    const [listing1, listing2] = await Promise.all([
      prisma.cropListing.create({
        data: {
          farmerId: farmer1.user.userId,
          categoryId: category.categoryId,
          cropName: 'Retrieval Tomato',
          description: 'Fresh retrieval test tomatoes.',
          pricePerUnit: 30,
          unit: 'KG',
          minOrderQty: 1,
          availableQty: 50,
          harvestDate: new Date('2026-11-20T00:00:00.000Z'),
        },
      }),
      prisma.cropListing.create({
        data: {
          farmerId: farmer2.user.userId,
          categoryId: category.categoryId,
          cropName: 'Retrieval Apples',
          description: 'Fresh retrieval test apples.',
          pricePerUnit: 120,
          unit: 'CRATE',
          minOrderQty: 1,
          availableQty: 50,
          harvestDate: new Date('2026-11-20T00:00:00.000Z'),
        },
      }),
    ]);

    const createResponse = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyer1.cookie },
      body: JSON.stringify({
        items: [
          { listingId: listing1.listingId, quantity: 3 },
          { listingId: listing2.listingId, quantity: 4 },
        ],
        fulfillmentMethod: 'DELIVERY',
        deliveryAddress: {
          recipientName: 'Fulfillment Recipient',
          recipientPhone: '+91 9876543210',
          addressLine1: '12 Market Road',
          city: 'Pune',
          state: 'Maharashtra',
          postalCode: '411001',
        },
      }),
    });
    const createdBody = await createResponse.json();
    assert.equal(createResponse.status, 201);
    const createdOrder = createdBody.data.order;
    const farmerOrder1 = createdOrder.farmerOrders.find(
      (entry) => entry.farmerId === farmer1.user.userId
    );
    const farmerOrder2 = createdOrder.farmerOrders.find(
      (entry) => entry.farmerId === farmer2.user.userId
    );

    const buyerList = await fetch(`${baseUrl}/api/orders?limit=1`, {
      headers: { Cookie: buyer1.cookie },
    });
    const buyerListBody = await buyerList.json();
    assert.equal(buyerList.status, 200);
    assert.equal(buyerListBody.data.orders.length, 1);
    assert.equal(buyerListBody.meta.pagination.total, 1);
    assert.equal(buyerListBody.data.orders[0].orderNumber, createdOrder.orderNumber);
    assertNoSensitiveFields(buyerListBody);

    const buyerPageTwo = await fetch(`${baseUrl}/api/orders?page=2&limit=1`, {
      headers: { Cookie: buyer1.cookie },
    });
    const buyerPageTwoBody = await buyerPageTwo.json();
    assert.equal(buyerPageTwo.status, 200);
    assert.equal(buyerPageTwoBody.data.orders.length, 0);

    const buyerDetail = await fetch(`${baseUrl}/api/orders/${createdOrder.orderId}`, {
      headers: { Cookie: buyer1.cookie },
    });
    const buyerDetailBody = await buyerDetail.json();
    assert.equal(buyerDetail.status, 200);
    assert.equal(buyerDetailBody.data.order.farmerOrders.length, 2);
    assert.equal(
      buyerDetailBody.data.order.farmerOrders[0].statusHistory[0].status,
      'PENDING'
    );
    assertNoSensitiveFields(buyerDetailBody);

    const otherBuyerDetail = await fetch(`${baseUrl}/api/orders/${createdOrder.orderId}`, {
      headers: { Cookie: buyer2.cookie },
    });
    assert.equal(otherBuyerDetail.status, 404);

    const farmerList = await fetch(`${baseUrl}/api/orders/farmer?status=pending&limit=1`, {
      headers: { Cookie: farmer1.cookie },
    });
    const farmerListBody = await farmerList.json();
    assert.equal(farmerList.status, 200);
    assert.equal(farmerListBody.data.farmerOrders.length, 1);
    assert.equal(farmerListBody.data.farmerOrders[0].farmerOrderId, farmerOrder1.farmerOrderId);
    assert.equal(farmerListBody.meta.pagination.total, 1);
    assertNoSensitiveFields(farmerListBody);

    const farmerDetail = await fetch(
      `${baseUrl}/api/orders/farmer/${farmerOrder1.farmerOrderId}`,
      { headers: { Cookie: farmer1.cookie } }
    );
    const farmerDetailBody = await farmerDetail.json();
    assert.equal(farmerDetail.status, 200);
    assert.equal(
      farmerDetailBody.data.farmerOrder.order.deliveryRecipientName,
      'Fulfillment Recipient'
    );
    assert.equal(farmerDetailBody.data.farmerOrder.orderItems[0].quantity, 3);
    assert.equal(farmerDetailBody.data.farmerOrder.statusHistory[0].status, 'PENDING');
    assertNoSensitiveFields(farmerDetailBody);

    const otherFarmerDetail = await fetch(
      `${baseUrl}/api/orders/farmer/${farmerOrder2.farmerOrderId}`,
      { headers: { Cookie: farmer1.cookie } }
    );
    assert.equal(otherFarmerDetail.status, 404);

    const buyerOnFarmerRoute = await fetch(`${baseUrl}/api/orders/farmer`, {
      headers: { Cookie: buyer1.cookie },
    });
    assert.equal(buyerOnFarmerRoute.status, 403);

    const farmerOnBuyerRoute = await fetch(`${baseUrl}/api/orders`, {
      headers: { Cookie: farmer1.cookie },
    });
    assert.equal(farmerOnBuyerRoute.status, 403);

    const invalidStatus = await fetch(`${baseUrl}/api/orders/farmer?status=unknown`, {
      headers: { Cookie: farmer1.cookie },
    });
    assert.equal(invalidStatus.status, 400);

    const invalidId = await fetch(`${baseUrl}/api/orders/not-an-id`, {
      headers: { Cookie: buyer1.cookie },
    });
    assert.equal(invalidId.status, 400);
  });
});
