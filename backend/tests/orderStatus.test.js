import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { disconnectPrisma, getPrisma } from '../src/lib/prisma.js';

const TEST_RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
let originalJwtSecret;
let originalSaltRounds;

function testEmail(prefix) {
  return `${prefix}.${TEST_RUN_ID}@annmitra.test`;
}

function getCookie(response) {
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
      email: testEmail(prefix),
      password: 'Password123!',
      role,
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  return { user: body.data.user, cookie: getCookie(response) };
}

async function createFarmer(baseUrl, prefix) {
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

async function createBuyer(baseUrl, prefix) {
  const buyer = await register(baseUrl, prefix, 'BUYER');
  const response = await fetch(`${baseUrl}/api/users/buyer-profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
    body: JSON.stringify({ buyerType: 'HOUSEHOLD', preferredLocation: 'Pune' }),
  });
  assert.equal(response.status, 200);
  return buyer;
}

async function place(baseUrl, cookie, listingId, quantity) {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      items: [{ listingId, quantity }],
      fulfillmentMethod: 'DELIVERY',
      deliveryAddress: {
        recipientName: 'Status Test Recipient',
        recipientPhone: '+91 9876543210',
        addressLine1: '12 Market Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
      },
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  return body.data.order;
}

async function placeMulti(baseUrl, cookie, items) {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      items,
      fulfillmentMethod: 'DELIVERY',
      deliveryAddress: {
        recipientName: 'Status Test Recipient',
        recipientPhone: '+91 9876543210',
        addressLine1: '12 Market Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
      },
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  return body.data.order;
}

async function updateStatus(baseUrl, cookie, farmerOrderId, status, note = undefined) {
  const response = await fetch(`${baseUrl}/api/orders/farmer/${farmerOrderId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ status, ...(note ? { note } : {}) }),
  });
  return { response, body: await response.json() };
}

async function cancel(baseUrl, cookie, orderId) {
  const response = await fetch(`${baseUrl}/api/orders/${orderId}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({}),
  });
  return { response, body: await response.json() };
}

async function cancelSuborder(baseUrl, cookie, orderId, farmerOrderId) {
  const response = await fetch(
    `${baseUrl}/api/orders/${orderId}/suborders/${farmerOrderId}/cancel`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({}),
    }
  );
  return { response, body: await response.json() };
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

test('farmer transitions and buyer cancellation enforce ownership, history, and stock safety', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const farmer = await createFarmer(baseUrl, 'status-farmer');
    const otherFarmer = await createFarmer(baseUrl, 'status-other-farmer');
    const buyer = await createBuyer(baseUrl, 'status-buyer');
    const otherBuyer = await createBuyer(baseUrl, 'status-other-buyer');
    const prisma = getPrisma();
    const category = await prisma.cropCategory.create({
      data: {
        slug: `status-${TEST_RUN_ID}`,
        name: `Status ${TEST_RUN_ID}`,
        icon: '🌾',
      },
    });
    const listing = await prisma.cropListing.create({
      data: {
        farmerId: farmer.user.userId,
        categoryId: category.categoryId,
        cropName: 'Status Test Crop',
        description: 'Fresh crop for status management tests.',
        pricePerUnit: 20,
        unit: 'KG',
        minOrderQty: 1,
        availableQty: 1000,
        harvestDate: new Date('2026-11-20T00:00:00.000Z'),
      },
    });
    const otherListing = await prisma.cropListing.create({
      data: {
        farmerId: otherFarmer.user.userId,
        categoryId: category.categoryId,
        cropName: 'Other Status Test Crop',
        description: 'Fresh crop for multi-farmer status tests.',
        pricePerUnit: 21,
        unit: 'KG',
        minOrderQty: 1,
        availableQty: 1000,
        harvestDate: new Date('2026-11-20T00:00:00.000Z'),
      },
    });

    const orderA = await place(baseUrl, buyer.cookie, listing.listingId, 10);
    const farmerOrderA = orderA.farmerOrders[0];

    assert.equal(
      (await updateStatus(baseUrl, otherFarmer.cookie, farmerOrderA.farmerOrderId, 'ACCEPTED')).response.status,
      404
    );
    assert.equal(
      (await updateStatus(baseUrl, buyer.cookie, farmerOrderA.farmerOrderId, 'ACCEPTED')).response.status,
      403
    );
    assert.equal(
      (await updateStatus(baseUrl, farmer.cookie, farmerOrderA.farmerOrderId, 'UNKNOWN')).response.status,
      400
    );

    const accepted = await updateStatus(
      baseUrl,
      farmer.cookie,
      farmerOrderA.farmerOrderId,
      'ACCEPTED',
      'Confirmed by farmer'
    );
    assert.equal(accepted.response.status, 200);
    assert.equal(accepted.body.data.farmerOrder.currentStatus, 'ACCEPTED');
    assert.equal(accepted.body.data.farmerOrder.statusHistory.at(-1).note, 'Confirmed by farmer');

    assert.equal(
      (await updateStatus(baseUrl, farmer.cookie, farmerOrderA.farmerOrderId, 'PENDING')).response.status,
      409
    );
    assert.equal(
      (await updateStatus(baseUrl, farmer.cookie, farmerOrderA.farmerOrderId, 'DISPATCHED')).response.status,
      200
    );
    assert.equal(
      (await updateStatus(baseUrl, farmer.cookie, farmerOrderA.farmerOrderId, 'DELIVERED')).response.status,
      200
    );
    assert.equal(
      (await updateStatus(baseUrl, farmer.cookie, farmerOrderA.farmerOrderId, 'REJECTED')).response.status,
      409
    );

    assert.equal((await cancel(baseUrl, buyer.cookie, orderA.orderId)).response.status, 409);
    assert.equal((await cancel(baseUrl, otherBuyer.cookie, orderA.orderId)).response.status, 404);

    const orderB = await place(baseUrl, buyer.cookie, listing.listingId, 8);
    const cancelled = await cancel(baseUrl, buyer.cookie, orderB.orderId);
    assert.equal(cancelled.response.status, 200);
    assert.equal(cancelled.body.data.order.farmerOrders[0].currentStatus, 'CANCELLED');
    assert.equal(cancelled.body.data.order.farmerOrders[0].statusHistory.at(-1).status, 'CANCELLED');

    const afterCancel = await prisma.cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(afterCancel.availableQty, 990);
    assert.equal((await cancel(baseUrl, buyer.cookie, orderB.orderId)).response.status, 409);
    const afterDuplicateCancel = await prisma.cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(afterDuplicateCancel.availableQty, 990);

    const orderC = await place(baseUrl, buyer.cookie, listing.listingId, 7);
    const rejected = await updateStatus(
      baseUrl,
      farmer.cookie,
      orderC.farmerOrders[0].farmerOrderId,
      'REJECTED'
    );
    assert.equal(rejected.response.status, 200);
    assert.equal(rejected.body.data.farmerOrder.statusHistory.at(-1).status, 'REJECTED');
    const afterReject = await prisma.cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(afterReject.availableQty, 990);

    const orderD = await place(baseUrl, buyer.cookie, listing.listingId, 5);
    const concurrentResults = await Promise.all([
      cancel(baseUrl, buyer.cookie, orderD.orderId),
      cancel(baseUrl, buyer.cookie, orderD.orderId),
    ]);
    assert.deepEqual(
      concurrentResults.map(({ response }) => response.status).sort((a, b) => a - b),
      [200, 409]
    );
    const afterConcurrentCancel = await prisma.cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(afterConcurrentCancel.availableQty, 990);

    const orderE = await place(baseUrl, buyer.cookie, listing.listingId, 4);
    assert.equal(
      (await updateStatus(baseUrl, farmer.cookie, orderE.farmerOrders[0].farmerOrderId, 'ACCEPTED')).response.status,
      200
    );
    assert.equal((await cancel(baseUrl, buyer.cookie, orderE.orderId)).response.status, 409);
    const afterIneligibleCancel = await prisma.cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(afterIneligibleCancel.availableQty, 986);

    const orderF = await placeMulti(baseUrl, buyer.cookie, [
      { listingId: listing.listingId, quantity: 6 },
      { listingId: otherListing.listingId, quantity: 7 },
    ]);
    const ownSuborderF = orderF.farmerOrders.find(
      (entry) => entry.farmerId === farmer.user.userId
    );
    const otherSuborderF = orderF.farmerOrders.find(
      (entry) => entry.farmerId === otherFarmer.user.userId
    );
    assert.equal(
      (await updateStatus(baseUrl, farmer.cookie, ownSuborderF.farmerOrderId, 'ACCEPTED')).response.status,
      200
    );
    const partialCancel = await cancelSuborder(
      baseUrl,
      buyer.cookie,
      orderF.orderId,
      otherSuborderF.farmerOrderId
    );
    assert.equal(partialCancel.response.status, 200);
    assert.equal(partialCancel.body.data.order.derivedStatus, 'PARTIALLY_PROCESSED');
    const partialDetail = await fetch(`${baseUrl}/api/orders/${orderF.orderId}`, {
      headers: { Cookie: buyer.cookie },
    });
    const partialDetailBody = await partialDetail.json();
    assert.deepEqual(
      partialDetailBody.data.order.farmerOrders.map((entry) => entry.currentStatus).sort(),
      ['ACCEPTED', 'CANCELLED']
    );
    assert.equal(
      (await cancelSuborder(baseUrl, otherBuyer.cookie, orderF.orderId, ownSuborderF.farmerOrderId)).response.status,
      404
    );
    assert.equal(
      (await cancelSuborder(baseUrl, buyer.cookie, orderA.orderId, ownSuborderF.farmerOrderId)).response.status,
      404
    );
    const [currentAfterPartial, otherAfterPartial] = await Promise.all([
      prisma.cropListing.findUnique({ where: { listingId: listing.listingId }, select: { availableQty: true } }),
      prisma.cropListing.findUnique({ where: { listingId: otherListing.listingId }, select: { availableQty: true } }),
    ]);
    assert.equal(currentAfterPartial.availableQty, 980);
    assert.equal(otherAfterPartial.availableQty, 1000);

    const orderG = await placeMulti(baseUrl, buyer.cookie, [
      { listingId: listing.listingId, quantity: 4 },
      { listingId: otherListing.listingId, quantity: 5 },
    ]);
    const rejectedSuborderG = orderG.farmerOrders.find(
      (entry) => entry.farmerId === otherFarmer.user.userId
    );
    assert.equal(
      (await updateStatus(baseUrl, otherFarmer.cookie, rejectedSuborderG.farmerOrderId, 'REJECTED')).response.status,
      200
    );
    const [currentAfterReject, otherAfterReject] = await Promise.all([
      prisma.cropListing.findUnique({ where: { listingId: listing.listingId }, select: { availableQty: true } }),
      prisma.cropListing.findUnique({ where: { listingId: otherListing.listingId }, select: { availableQty: true } }),
    ]);
    assert.equal(currentAfterReject.availableQty, 976);
    assert.equal(otherAfterReject.availableQty, 1000);

    const orderH = await place(baseUrl, buyer.cookie, listing.listingId, 2);
    const raceResults = await Promise.all([
      cancel(baseUrl, buyer.cookie, orderH.orderId),
      updateStatus(baseUrl, farmer.cookie, orderH.farmerOrders[0].farmerOrderId, 'REJECTED'),
    ]);
    assert.deepEqual(
      raceResults.map(({ response }) => response.status).sort((a, b) => a - b),
      [200, 409]
    );
    const afterCancelRejectRace = await prisma.cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(afterCancelRejectRace.availableQty, 976);

    const orderI = await place(baseUrl, buyer.cookie, listing.listingId, 3);
    const suborderCancelResults = await Promise.all([
      cancelSuborder(baseUrl, buyer.cookie, orderI.orderId, orderI.farmerOrders[0].farmerOrderId),
      cancelSuborder(baseUrl, buyer.cookie, orderI.orderId, orderI.farmerOrders[0].farmerOrderId),
    ]);
    assert.deepEqual(
      suborderCancelResults.map(({ response }) => response.status).sort((a, b) => a - b),
      [200, 409]
    );
    const afterRepeatedSuborderCancel = await prisma.cropListing.findUnique({
      where: { listingId: listing.listingId },
      select: { availableQty: true },
    });
    assert.equal(afterRepeatedSuborderCancel.availableQty, 976);
  });
});
