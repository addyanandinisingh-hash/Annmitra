import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { disconnectPrisma, getPrisma } from '../src/lib/prisma.js';

const TEST_RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const createdUserIds = [];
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
    const { port } = server.address();
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

async function registerUserForTest(baseUrl, { name, email, password, role }) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, role }),
  });
  const body = await res.json();
  assert.equal(res.status, 201);
  createdUserIds.push(body.data.user.userId);
  return {
    user: body.data.user,
    cookie: extractCookieHeader(res),
  };
}

before(() => {
  originalJwtSecret = process.env.JWT_SECRET;
  originalSaltRounds = process.env.BCRYPT_SALT_ROUNDS;
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'annmitra-test-jwt-secret-key-min-32-chars';
  process.env.BCRYPT_SALT_ROUNDS = '10';
});

after(async () => {
  try {
    if (createdUserIds.length > 0) {
      const prisma = getPrisma();
      await prisma.user.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
    }
  } finally {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }

    if (originalSaltRounds === undefined) {
      delete process.env.BCRYPT_SALT_ROUNDS;
    } else {
      process.env.BCRYPT_SALT_ROUNDS = originalSaltRounds;
    }

    await disconnectPrisma();
  }
});

test('profile and address endpoints reject unauthenticated requests with 401', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const endpoints = [
      ['GET', '/api/users/profile'],
      ['PATCH', '/api/users/profile'],
      ['GET', '/api/users/farmer-profile'],
      ['PUT', '/api/users/farmer-profile'],
      ['GET', '/api/users/buyer-profile'],
      ['PUT', '/api/users/buyer-profile'],
      ['GET', '/api/addresses'],
      ['POST', '/api/addresses'],
      ['PATCH', '/api/addresses/1'],
      ['PATCH', '/api/addresses/1/default'],
      ['DELETE', '/api/addresses/1'],
    ];

    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, { method });
      const body = await res.json();
      assert.equal(res.status, 401, `${method} ${path} should return 401`);
      assert.equal(body.error.code, 'UNAUTHORIZED');
    }
  });
});

test('authenticated user can retrieve and update basic profile with validation and phone uniqueness', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const farmer = await registerUserForTest(baseUrl, {
      name: 'Ramesh Patel',
      email: makeTestEmail('profile-farmer'),
      password: 'Password123!',
      role: 'FARMER',
    });

    const buyer = await registerUserForTest(baseUrl, {
      name: 'Priya Sharma',
      email: makeTestEmail('profile-buyer'),
      password: 'Password123!',
      role: 'BUYER',
    });

    // Retrieve initial profile
    const getRes = await fetch(`${baseUrl}/api/users/profile`, {
      headers: { Cookie: farmer.cookie },
    });
    const getBody = await getRes.json();
    assert.equal(getRes.status, 200);
    assert.equal(getBody.data.profile.userId, farmer.user.userId);
    assert.equal(getBody.data.profile.name, 'Ramesh Patel');
    assert.equal(getBody.data.profile.farmerProfile, null);
    assert.equal('passwordHash' in getBody.data.profile, false);

    // Update name and phone
    const sharedPhone = `+91 98${String(Date.now()).slice(-8)}`;
    const patchRes = await fetch(`${baseUrl}/api/users/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: farmer.cookie,
      },
      body: JSON.stringify({
        name: 'Ramesh K. Patel',
        phone: sharedPhone,
      }),
    });
    const patchBody = await patchRes.json();
    assert.equal(patchRes.status, 200);
    assert.equal(patchBody.data.profile.name, 'Ramesh K. Patel');
    assert.equal(patchBody.data.profile.phone, sharedPhone);

    // Validation error on empty PATCH body
    const emptyPatch = await fetch(`${baseUrl}/api/users/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: farmer.cookie,
      },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);
    assert.equal((await emptyPatch.json()).error.code, 'VALIDATION_ERROR');

    // Validation error on invalid phone
    const badPhone = await fetch(`${baseUrl}/api/users/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: farmer.cookie,
      },
      body: JSON.stringify({ phone: 'abc' }),
    });
    assert.equal(badPhone.status, 400);

    // Conflict when another user attempts to claim the same phone
    const dupPhone = await fetch(`${baseUrl}/api/users/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: buyer.cookie,
      },
      body: JSON.stringify({ phone: sharedPhone }),
    });
    const dupPhoneBody = await dupPhone.json();
    assert.equal(dupPhone.status, 409);
    assert.equal(dupPhoneBody.error.code, 'CONFLICT');
  });
});

test('farmer profile APIs enforce FARMER role, validation, and protect verification fields', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const farmer = await registerUserForTest(baseUrl, {
      name: 'Suresh Gaikwad',
      email: makeTestEmail('fp-farmer'),
      password: 'Password123!',
      role: 'FARMER',
    });
    const buyer = await registerUserForTest(baseUrl, {
      name: 'Buyer Only',
      email: makeTestEmail('fp-buyer'),
      password: 'Password123!',
      role: 'BUYER',
    });

    // Not created yet -> 404
    const missingRes = await fetch(`${baseUrl}/api/users/farmer-profile`, {
      headers: { Cookie: farmer.cookie },
    });
    assert.equal(missingRes.status, 404);

    // Buyer cannot access farmer profile endpoints -> 403
    const forbiddenGet = await fetch(`${baseUrl}/api/users/farmer-profile`, {
      headers: { Cookie: buyer.cookie },
    });
    assert.equal(forbiddenGet.status, 403);
    assert.equal((await forbiddenGet.json()).error.code, 'FORBIDDEN');

    const forbiddenPut = await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: buyer.cookie,
      },
      body: JSON.stringify({
        farmName: 'Unauthorized Farm',
        farmLocation: 'Pune',
        mandiRegion: 'Pune',
      }),
    });
    assert.equal(forbiddenPut.status, 403);

    // Validation error on missing fields
    const invalidPut = await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: farmer.cookie,
      },
      body: JSON.stringify({ farmName: 'A' }),
    });
    assert.equal(invalidPut.status, 400);
    assert.equal((await invalidPut.json()).error.code, 'VALIDATION_ERROR');

    // Create farmer profile (attempting to pass isVerified=true must be ignored)
    const putRes = await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: farmer.cookie,
      },
      body: JSON.stringify({
        farmName: 'Sahyadri Agro',
        farmLocation: 'Lasalgaon, Nashik',
        mandiRegion: 'Nashik APMC',
        isVerified: true,
      }),
    });
    const putBody = await putRes.json();
    assert.equal(putRes.status, 200);
    assert.equal(putBody.data.farmerProfile.farmName, 'Sahyadri Agro');
    assert.equal(putBody.data.farmerProfile.mandiRegion, 'Nashik APMC');
    assert.equal(putBody.data.farmerProfile.isVerified, false);
    assert.equal(putBody.data.farmerProfile.verifiedAt, null);

    // Partial update via PATCH
    const patchRes = await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: farmer.cookie,
      },
      body: JSON.stringify({ mandiRegion: 'Lasalgaon Mandi' }),
    });
    const patchBody = await patchRes.json();
    assert.equal(patchRes.status, 200);
    assert.equal(patchBody.data.farmerProfile.farmName, 'Sahyadri Agro');
    assert.equal(patchBody.data.farmerProfile.mandiRegion, 'Lasalgaon Mandi');

    // Included in /api/users/profile
    const fullProfileRes = await fetch(`${baseUrl}/api/users/profile`, {
      headers: { Cookie: farmer.cookie },
    });
    const fullProfileBody = await fullProfileRes.json();
    assert.equal(
      fullProfileBody.data.profile.farmerProfile.mandiRegion,
      'Lasalgaon Mandi'
    );
  });
});

test('buyer profile APIs enforce BUYER role and validation', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const buyer = await registerUserForTest(baseUrl, {
      name: 'Addya Singh',
      email: makeTestEmail('bp-buyer'),
      password: 'Password123!',
      role: 'BUYER',
    });
    const farmer = await registerUserForTest(baseUrl, {
      name: 'Farmer Only',
      email: makeTestEmail('bp-farmer'),
      password: 'Password123!',
      role: 'FARMER',
    });

    // Not created yet -> 404
    const missingRes = await fetch(`${baseUrl}/api/users/buyer-profile`, {
      headers: { Cookie: buyer.cookie },
    });
    assert.equal(missingRes.status, 404);

    // Farmer cannot access buyer profile endpoints -> 403
    const forbiddenGet = await fetch(`${baseUrl}/api/users/buyer-profile`, {
      headers: { Cookie: farmer.cookie },
    });
    assert.equal(forbiddenGet.status, 403);

    // Validation error on invalid buyerType
    const invalidPut = await fetch(`${baseUrl}/api/users/buyer-profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: buyer.cookie,
      },
      body: JSON.stringify({
        buyerType: 'WHOLESALE_GIANT',
        preferredLocation: 'Mumbai',
      }),
    });
    assert.equal(invalidPut.status, 400);
    assert.equal((await invalidPut.json()).error.code, 'VALIDATION_ERROR');

    // Create buyer profile via PUT
    const putRes = await fetch(`${baseUrl}/api/users/buyer-profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: buyer.cookie,
      },
      body: JSON.stringify({
        buyerType: 'RETAIL_STORE',
        businessName: 'FreshBasket Mart',
        preferredLocation: 'Mumbai, Maharashtra',
      }),
    });
    const putBody = await putRes.json();
    assert.equal(putRes.status, 200);
    assert.equal(putBody.data.buyerProfile.buyerType, 'RETAIL_STORE');
    assert.equal(putBody.data.buyerProfile.businessName, 'FreshBasket Mart');

    // Partial update via PATCH
    const patchRes = await fetch(`${baseUrl}/api/users/buyer-profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: buyer.cookie,
      },
      body: JSON.stringify({
        buyerType: 'HOUSEHOLD',
        businessName: '',
      }),
    });
    const patchBody = await patchRes.json();
    assert.equal(patchRes.status, 200);
    assert.equal(patchBody.data.buyerProfile.buyerType, 'HOUSEHOLD');
    assert.equal(patchBody.data.buyerProfile.businessName, null);
    assert.equal(
      patchBody.data.buyerProfile.preferredLocation,
      'Mumbai, Maharashtra'
    );
  });
});

test('address CRUD manages defaults atomically and blocks cross-user access', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const owner = await registerUserForTest(baseUrl, {
      name: 'Address Owner',
      email: makeTestEmail('addr-owner'),
      password: 'Password123!',
      role: 'BUYER',
    });

    const otherUser = await registerUserForTest(baseUrl, {
      name: 'Other User',
      email: makeTestEmail('addr-other'),
      password: 'Password123!',
      role: 'FARMER',
    });

    // Validation error on invalid address payload
    const badCreate = await fetch(`${baseUrl}/api/addresses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: owner.cookie,
      },
      body: JSON.stringify({
        label: '',
        recipientName: 'A',
        recipientPhone: '12',
        addressLine1: 'ab',
        city: 'X',
        state: 'Y',
        postalCode: '!',
      }),
    });
    assert.equal(badCreate.status, 400);
    assert.equal((await badCreate.json()).error.code, 'VALIDATION_ERROR');

    // First address becomes default automatically when isDefault omitted
    const create1 = await fetch(`${baseUrl}/api/addresses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: owner.cookie,
      },
      body: JSON.stringify({
        label: 'Home',
        recipientName: 'Addya Singh',
        recipientPhone: '+91 98765 00112',
        addressLine1: 'Flat 402, Green Acres',
        addressLine2: 'Ghodbunder Road',
        city: 'Thane',
        state: 'Maharashtra',
        postalCode: '400607',
      }),
    });
    const addr1 = (await create1.json()).data.address;
    assert.equal(create1.status, 201);
    assert.equal(addr1.isDefault, true);

    // Second address created with isDefault=true atomically replaces previous default
    const create2 = await fetch(`${baseUrl}/api/addresses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: owner.cookie,
      },
      body: JSON.stringify({
        label: 'Store',
        recipientName: 'Addya Mart',
        recipientPhone: '+91 98765 00113',
        addressLine1: 'Shop 14, APMC Market',
        city: 'Navi Mumbai',
        state: 'Maharashtra',
        postalCode: '400703',
        isDefault: true,
      }),
    });
    const addr2 = (await create2.json()).data.address;
    assert.equal(create2.status, 201);
    assert.equal(addr2.isDefault, true);

    // List shows both with default first and only one default
    const listRes = await fetch(`${baseUrl}/api/addresses`, {
      headers: { Cookie: owner.cookie },
    });
    const listBody = await listRes.json();
    assert.equal(listRes.status, 200);
    assert.equal(listBody.data.addresses.length, 2);
    assert.equal(listBody.data.addresses[0].addressId, addr2.addressId);
    assert.equal(listBody.data.addresses[0].isDefault, true);
    assert.equal(listBody.data.addresses[1].isDefault, false);

    // Update address 1 fields
    const updateRes = await fetch(`${baseUrl}/api/addresses/${addr1.addressId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: owner.cookie,
      },
      body: JSON.stringify({ city: 'Thane West' }),
    });
    const updatedAddr1 = (await updateRes.json()).data.address;
    assert.equal(updateRes.status, 200);
    assert.equal(updatedAddr1.city, 'Thane West');

    // Explicitly switch default back to address 1
    const defaultRes = await fetch(
      `${baseUrl}/api/addresses/${addr1.addressId}/default`,
      {
        method: 'PATCH',
        headers: { Cookie: owner.cookie },
      }
    );
    const defaultBody = await defaultRes.json();
    assert.equal(defaultRes.status, 200);
    assert.equal(defaultBody.data.address.isDefault, true);

    // Cross-user ownership checks -> all must return 403
    for (const [method, path, payload] of [
      ['GET', `/api/addresses/${addr1.addressId}`],
      ['PATCH', `/api/addresses/${addr1.addressId}`, { city: 'Hacked' }],
      ['PATCH', `/api/addresses/${addr1.addressId}/default`],
      ['DELETE', `/api/addresses/${addr1.addressId}`],
    ]) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Cookie: otherUser.cookie,
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
      const body = await res.json();
      assert.equal(res.status, 403, `Other user ${method} ${path} must return 403`);
      assert.equal(body.error.code, 'FORBIDDEN');
    }

    // Other user's list remains empty
    const otherList = await fetch(`${baseUrl}/api/addresses`, {
      headers: { Cookie: otherUser.cookie },
    });
    assert.deepEqual((await otherList.json()).data.addresses, []);

    // Delete default address 1 -> remaining address 2 becomes default
    const deleteRes = await fetch(`${baseUrl}/api/addresses/${addr1.addressId}`, {
      method: 'DELETE',
      headers: { Cookie: owner.cookie },
    });
    assert.equal(deleteRes.status, 200);

    const afterDeleteList = await (
      await fetch(`${baseUrl}/api/addresses`, {
        headers: { Cookie: owner.cookie },
      })
    ).json();
    assert.equal(afterDeleteList.data.addresses.length, 1);
    assert.equal(afterDeleteList.data.addresses[0].addressId, addr2.addressId);
    assert.equal(afterDeleteList.data.addresses[0].isDefault, true);

    // Deleted address -> 404; invalid ID param -> 400
    const notFoundRes = await fetch(`${baseUrl}/api/addresses/${addr1.addressId}`, {
      headers: { Cookie: owner.cookie },
    });
    assert.equal(notFoundRes.status, 404);

    const badIdRes = await fetch(`${baseUrl}/api/addresses/not-an-id`, {
      headers: { Cookie: owner.cookie },
    });
    assert.equal(badIdRes.status, 400);
  });
});
