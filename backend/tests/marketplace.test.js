import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { createApp } from '../src/app.js';
import { disconnectPrisma, getPrisma } from '../src/lib/prisma.js';

const TEST_RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const createdUserIds = [];
const createdCategoryIds = [];
const createdListingIds = [];
const createdOrderIds = [];
let originalJwtSecret;
let originalSaltRounds;

function makeTestEmail(prefix) {
  return `${prefix}.${TEST_RUN_ID}@annmitra.test`;
}

function makeTestSlug(prefix) {
  return `${prefix}-${TEST_RUN_ID}`;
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

async function registerAndLogin(baseUrl, { name, email, password, role }) {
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

let adminSeq = 0;

async function createAdminAndLogin(baseUrl) {
  const prisma = getPrisma();
  adminSeq += 1;
  const email = makeTestEmail(`mkt-admin-${adminSeq}`);
  const password = 'AdminPassword123!';
  const passwordHash = await bcrypt.hash(password, 10);

  const adminUser = await prisma.$transaction(async (tx) => {
    const roleRecord = await tx.role.upsert({
      where: { roleName: 'ADMIN' },
      update: {},
      create: { roleName: 'ADMIN' },
      select: { roleId: true },
    });

    const user = await tx.user.create({
      data: {
        fullName: 'Marketplace Admin',
        email,
        passwordHash,
      },
      select: { userId: true, email: true, fullName: true },
    });

    await tx.userRole.create({
      data: {
        userId: user.userId,
        roleId: roleRecord.roleId,
      },
    });

    return user;
  });

  createdUserIds.push(adminUser.userId);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);

  return {
    user: adminUser,
    cookie: extractCookieHeader(loginRes),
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
    const prisma = getPrisma();

    if (createdOrderIds.length > 0) {
      const farmerOrders = await prisma.farmerOrder.findMany({
        where: { orderId: { in: createdOrderIds } },
        select: { farmerOrderId: true },
      });
      const farmerOrderIds = farmerOrders.map((fo) => fo.farmerOrderId);

      if (farmerOrderIds.length > 0) {
        await prisma.orderItem.deleteMany({
          where: { farmerOrderId: { in: farmerOrderIds } },
        });
        await prisma.farmerOrder.deleteMany({
          where: { farmerOrderId: { in: farmerOrderIds } },
        });
      }

      await prisma.order.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
    }

    if (createdListingIds.length > 0) {
      await prisma.cropListing.deleteMany({
        where: { listingId: { in: createdListingIds } },
      });
    }

    if (createdCategoryIds.length > 0) {
      await prisma.cropCategory.deleteMany({
        where: { categoryId: { in: createdCategoryIds } },
      });
    }

    if (createdUserIds.length > 0) {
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

test('categories support public browsing and ADMIN-only CRUD with 409 deletion protection', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const admin = await createAdminAndLogin(baseUrl);
    const farmer = await registerAndLogin(baseUrl, {
      name: 'Category Test Farmer',
      email: makeTestEmail('cat-farmer'),
      password: 'Password123!',
      role: 'FARMER',
    });
    const buyer = await registerAndLogin(baseUrl, {
      name: 'Category Test Buyer',
      email: makeTestEmail('cat-buyer'),
      password: 'Password123!',
      role: 'BUYER',
    });

    const slug = makeTestSlug('veg');
    const name = `Fresh Vegetables ${TEST_RUN_ID}`;

    // Unauthenticated, FARMER, and BUYER cannot create categories
    assert.equal(
      (
        await fetch(`${baseUrl}/api/categories`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, name, icon: '🥦' }),
        })
      ).status,
      401
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/categories`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: farmer.cookie },
          body: JSON.stringify({ slug, name, icon: '🥦' }),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/categories`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
          body: JSON.stringify({ slug, name, icon: '🥦' }),
        })
      ).status,
      403
    );

    // Invalid category input -> 400
    const badCat = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ slug: 'Invalid Slug!', name: 'A', icon: '' }),
    });
    assert.equal(badCat.status, 400);
    assert.equal((await badCat.json()).error.code, 'VALIDATION_ERROR');

    // ADMIN creates category -> 201
    const createRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ slug, name, icon: '🥦' }),
    });
    const createBody = await createRes.json();
    assert.equal(createRes.status, 201);
    const categoryId = createBody.data.category.categoryId;
    createdCategoryIds.push(categoryId);

    // Duplicate slug -> 409
    const dupRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ slug, name: `${name} 2`, icon: '🥕' }),
    });
    assert.equal(dupRes.status, 409);

    // Public list and single retrieval by ID and slug
    const listRes = await fetch(`${baseUrl}/api/categories`);
    const listBody = await listRes.json();
    assert.equal(listRes.status, 200);
    assert.ok(listBody.data.categories.some((c) => c.categoryId === categoryId));

    const byIdRes = await fetch(`${baseUrl}/api/categories/${categoryId}`);
    assert.equal(byIdRes.status, 200);
    assert.equal((await byIdRes.json()).data.category.slug, slug);

    const bySlugRes = await fetch(`${baseUrl}/api/categories/${slug}`);
    assert.equal(bySlugRes.status, 200);
    assert.equal((await bySlugRes.json()).data.category.categoryId, categoryId);

    // ADMIN updates category
    const patchRes = await fetch(`${baseUrl}/api/categories/${categoryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ icon: '🥬' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).data.category.icon, '🥬');

    // Non-admin cannot delete category
    assert.equal(
      (
        await fetch(`${baseUrl}/api/categories/${categoryId}`, {
          method: 'DELETE',
          headers: { Cookie: farmer.cookie },
        })
      ).status,
      403
    );

    // Temp category can be deleted when unreferenced
    const tempRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        slug: makeTestSlug('temp'),
        name: `Temp Cat ${TEST_RUN_ID}`,
        icon: '🌾',
      }),
    });
    const tempCatId = (await tempRes.json()).data.category.categoryId;
    const delRes = await fetch(`${baseUrl}/api/categories/${tempCatId}`, {
      method: 'DELETE',
      headers: { Cookie: admin.cookie },
    });
    assert.equal(delRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/categories/${tempCatId}`)).status, 404);
  });
});

test('marketplace browsing supports search, filtering, sorting, pagination, and excludes unavailable listings', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const admin = await createAdminAndLogin(baseUrl);
    const farmer1 = await registerAndLogin(baseUrl, {
      name: 'Ramesh Patel',
      email: makeTestEmail('mkt-f1'),
      password: 'Password123!',
      role: 'FARMER',
    });
    const farmer2 = await registerAndLogin(baseUrl, {
      name: 'Suresh Gaikwad',
      email: makeTestEmail('mkt-f2'),
      password: 'Password123!',
      role: 'FARMER',
    });
    const buyer = await registerAndLogin(baseUrl, {
      name: 'Market Buyer',
      email: makeTestEmail('mkt-buyer'),
      password: 'Password123!',
      role: 'BUYER',
    });

    // Farmer without profile cannot create crop listing -> 400
    const vegRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        slug: makeTestSlug('produce'),
        name: `Produce ${TEST_RUN_ID}`,
        icon: '🍅',
      }),
    });
    const vegCat = (await vegRes.json()).data.category;
    createdCategoryIds.push(vegCat.categoryId);

    const fruitRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        slug: makeTestSlug('fruits'),
        name: `Fruits ${TEST_RUN_ID}`,
        icon: '🍎',
      }),
    });
    const fruitCat = (await fruitRes.json()).data.category;
    createdCategoryIds.push(fruitCat.categoryId);

    const noProfileRes = await fetch(`${baseUrl}/api/crops`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: farmer1.cookie },
      body: JSON.stringify({
        categoryId: vegCat.categoryId,
        cropName: 'Early Tomato',
        description: 'Fresh naturally ripened tomatoes.',
        pricePerUnit: 25,
        unit: 'kg',
        minOrderQty: 5,
        availableQty: 100,
        harvestDate: '2026-11-20',
      }),
    });
    assert.equal(noProfileRes.status, 400);

    // Complete farmer profiles
    await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: farmer1.cookie },
      body: JSON.stringify({
        farmName: 'Patel Organic Farms',
        farmLocation: `Nashik-${TEST_RUN_ID}`,
        mandiRegion: 'Nashik APMC',
      }),
    });
    await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: farmer2.cookie },
      body: JSON.stringify({
        farmName: 'Sahyadri Agro',
        farmLocation: `Pune-${TEST_RUN_ID}`,
        mandiRegion: 'Pune Gultekdi',
      }),
    });

    // Buyer and Admin cannot create crops -> 403
    assert.equal(
      (
        await fetch(`${baseUrl}/api/crops`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
          body: JSON.stringify({}),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/crops`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
          body: JSON.stringify({}),
        })
      ).status,
      403
    );

    // Create 4 listings: 3 active & available, 1 out-of-stock, 1 inactive
    const createCrop = async (cookie, payload) => {
      const r = await fetch(`${baseUrl}/api/crops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify(payload),
      });
      const b = await r.json();
      assert.equal(r.status, 201);
      createdListingIds.push(b.data.crop.listingId);
      return b.data.crop;
    };

    const tomato = await createCrop(farmer1.cookie, {
      categoryId: vegCat.categoryId,
      cropName: `Desi Hybrid Tomato ${TEST_RUN_ID}`,
      hindiName: 'टमाटर',
      description: 'Juicy farm-fresh tomatoes harvested at sunrise.',
      pricePerUnit: 24,
      unit: 'kg',
      minOrderQty: 10,
      availableQty: 400,
      harvestDate: '2026-11-20',
      badge: 'Fresh Harvest',
      images: [
        {
          imageUrl: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea',
          isPrimary: true,
        },
      ],
    });

    const onion = await createCrop(farmer1.cookie, {
      categoryId: vegCat.categoryId,
      cropName: `Nashik Red Onion ${TEST_RUN_ID}`,
      hindiName: 'प्याज',
      description: 'Cured grade-A red onions with long shelf life.',
      pricePerUnit: 40,
      unit: 'kg',
      minOrderQty: 20,
      availableQty: 800,
      harvestDate: '2026-11-18',
    });

    const apple = await createCrop(farmer2.cookie, {
      categoryId: fruitCat.categoryId,
      cropName: `Royal Apple ${TEST_RUN_ID}`,
      description: 'Crisp orchard apples directly from farm.',
      pricePerUnit: 120,
      unit: 'crate',
      minOrderQty: 1,
      availableQty: 50,
      harvestDate: '2026-11-19',
    });

    const outOfStock = await createCrop(farmer2.cookie, {
      categoryId: fruitCat.categoryId,
      cropName: `Sold Out Mango ${TEST_RUN_ID}`,
      description: 'Seasonal mangoes currently sold out.',
      pricePerUnit: 95,
      unit: 'dozen',
      minOrderQty: 2,
      availableQty: 0,
      harvestDate: '2026-11-19',
    });

    const inactiveCrop = await createCrop(farmer1.cookie, {
      categoryId: vegCat.categoryId,
      cropName: `Hidden Spinach ${TEST_RUN_ID}`,
      description: 'Draft listing not yet active.',
      pricePerUnit: 20,
      unit: 'kg',
      minOrderQty: 5,
      availableQty: 100,
      harvestDate: '2026-11-19',
      isActive: false,
    });

    // Safe public farmer data check (no email/phone/passwordHash)
    assert.equal('email' in tomato.farmer, false);
    assert.equal('phone' in tomato.farmer, false);
    assert.equal('passwordHash' in tomato.farmer, false);
    assert.equal(tomato.farmer.farmName, 'Patel Organic Farms');

    // Search scoped to this test run excludes inactive & out-of-stock by default
    const browseAll = await fetch(
      `${baseUrl}/api/crops?search=${encodeURIComponent(TEST_RUN_ID)}&sort=price_asc`
    );
    const browseBody = await browseAll.json();
    assert.equal(browseAll.status, 200);
    assert.deepEqual(
      browseBody.data.crops.map((c) => c.listingId),
      [tomato.listingId, onion.listingId, apple.listingId]
    );

    // availableOnly=false includes out-of-stock active listing, still excludes inactive
    const includeZero = await fetch(
      `${baseUrl}/api/crops?search=${encodeURIComponent(TEST_RUN_ID)}&availableOnly=false&sort=price_desc`
    );
    const includeZeroIds = (await includeZero.json()).data.crops.map((c) => c.listingId);
    assert.ok(includeZeroIds.includes(outOfStock.listingId));
    assert.equal(includeZeroIds.includes(inactiveCrop.listingId), false);

    // Category filter (by slug) + location filter + price range
    const filteredRes = await fetch(
      `${baseUrl}/api/crops?search=${encodeURIComponent(TEST_RUN_ID)}&category=${vegCat.slug}&location=${encodeURIComponent(`Nashik-${TEST_RUN_ID}`)}&minPrice=20&maxPrice=30`
    );
    const filteredBody = await filteredRes.json();
    assert.equal(filteredBody.data.crops.length, 1);
    assert.equal(filteredBody.data.crops[0].listingId, tomato.listingId);

    // Pagination check
    const page1 = await (
      await fetch(
        `${baseUrl}/api/crops?search=${encodeURIComponent(TEST_RUN_ID)}&sort=price_asc&page=1&limit=2`
      )
    ).json();
    const page2 = await (
      await fetch(
        `${baseUrl}/api/crops?search=${encodeURIComponent(TEST_RUN_ID)}&sort=price_asc&page=2&limit=2`
      )
    ).json();
    assert.equal(page1.data.crops.length, 2);
    assert.equal(page2.data.crops.length, 1);
    assert.equal(page1.meta.pagination.total, 3);
    assert.equal(page1.meta.pagination.totalPages, 2);

    // Public single listing detail returns 200 for active and 404 for inactive
    assert.equal(
      (await fetch(`${baseUrl}/api/crops/${tomato.listingId}`)).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/crops/${inactiveCrop.listingId}`)).status,
      404
    );

    // Farmer's own listings include inactive and out-of-stock listings
    const mineRes = await fetch(`${baseUrl}/api/crops/mine`, {
      headers: { Cookie: farmer1.cookie },
    });
    const mineIds = (await mineRes.json()).data.crops.map((c) => c.listingId);
    assert.ok(mineIds.includes(tomato.listingId));
    assert.ok(mineIds.includes(inactiveCrop.listingId));
    assert.equal(mineIds.includes(apple.listingId), false);

    // Deleting category that has listings fails with 409 Conflict
    const catDeleteConflict = await fetch(
      `${baseUrl}/api/categories/${vegCat.categoryId}`,
      {
        method: 'DELETE',
        headers: { Cookie: admin.cookie },
      }
    );
    assert.equal(catDeleteConflict.status, 409);
  });
});

test('crop updates, deletion, ownership checks, image metadata, and order reference protection', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const admin = await createAdminAndLogin(baseUrl);
    const owner = await registerAndLogin(baseUrl, {
      name: 'Owner Farmer',
      email: makeTestEmail('own-f1'),
      password: 'Password123!',
      role: 'FARMER',
    });
    const otherFarmer = await registerAndLogin(baseUrl, {
      name: 'Other Farmer',
      email: makeTestEmail('own-f2'),
      password: 'Password123!',
      role: 'FARMER',
    });
    const buyer = await registerAndLogin(baseUrl, {
      name: 'Order Ref Buyer',
      email: makeTestEmail('own-buyer'),
      password: 'Password123!',
      role: 'BUYER',
    });

    await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        farmName: 'Owner Farm',
        farmLocation: 'Pune',
        mandiRegion: 'Pune',
      }),
    });
    await fetch(`${baseUrl}/api/users/farmer-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: otherFarmer.cookie },
      body: JSON.stringify({
        farmName: 'Other Farm',
        farmLocation: 'Satara',
        mandiRegion: 'Satara',
      }),
    });
    await fetch(`${baseUrl}/api/users/buyer-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: buyer.cookie },
      body: JSON.stringify({
        buyerType: 'HOUSEHOLD',
        preferredLocation: 'Mumbai',
      }),
    });

    const catRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        slug: makeTestSlug('spices'),
        name: `Spices ${TEST_RUN_ID}`,
        icon: '🌶️',
      }),
    });
    const cat = (await catRes.json()).data.category;
    createdCategoryIds.push(cat.categoryId);

    // Invalid crop creation -> 400
    const badCrop = await fetch(`${baseUrl}/api/crops`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        categoryId: cat.categoryId,
        cropName: 'A',
        description: 'bad',
        pricePerUnit: -10,
        unit: 'liters',
        minOrderQty: 0,
        availableQty: -1,
        harvestDate: 'not-a-date',
      }),
    });
    assert.equal(badCrop.status, 400);
    assert.equal((await badCrop.json()).error.code, 'VALIDATION_ERROR');

    // Create listing
    const createRes = await fetch(`${baseUrl}/api/crops`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        categoryId: cat.categoryId,
        cropName: 'Salem Turmeric',
        description: 'High curcumin organic turmeric fingers.',
        pricePerUnit: 165,
        unit: 'KG',
        minOrderQty: 5,
        availableQty: 200,
        harvestDate: '2026-11-10',
      }),
    });
    const listing = (await createRes.json()).data.crop;
    assert.equal(createRes.status, 201);
    createdListingIds.push(listing.listingId);

    // Update by owner (attempting to pass farmerId must not change ownership)
    const patchRes = await fetch(`${baseUrl}/api/crops/${listing.listingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        pricePerUnit: 175,
        farmerId: otherFarmer.user.userId,
      }),
    });
    const patched = (await patchRes.json()).data.crop;
    assert.equal(patchRes.status, 200);
    assert.equal(patched.pricePerUnit, 175);
    assert.equal(patched.farmer.userId, owner.user.userId);

    // Other farmer cannot update or delete -> 403
    assert.equal(
      (
        await fetch(`${baseUrl}/api/crops/${listing.listingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: otherFarmer.cookie },
          body: JSON.stringify({ pricePerUnit: 1 }),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/crops/${listing.listingId}`, {
          method: 'DELETE',
          headers: { Cookie: otherFarmer.cookie },
        })
      ).status,
      403
    );

    // Image metadata: unsafe URL rejected -> 400
    assert.equal(
      (
        await fetch(`${baseUrl}/api/crops/${listing.listingId}/images`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
          body: JSON.stringify({ imageUrl: 'javascript:alert(1)' }),
        })
      ).status,
      400
    );

    // Add first image (auto-primary, displayOrder 0) and second image (explicit primary)
    const img1Res = await fetch(`${baseUrl}/api/crops/${listing.listingId}/images`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        imageUrl: 'https://images.unsplash.com/photo-1615485500704-8e990f9900f7',
      }),
    });
    const img1 = (await img1Res.json()).data.image;
    assert.equal(img1Res.status, 201);
    assert.equal(img1.isPrimary, true);
    assert.equal(img1.displayOrder, 0);

    const img2Res = await fetch(`${baseUrl}/api/crops/${listing.listingId}/images`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        imageUrl: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d',
        isPrimary: true,
        displayOrder: 1,
      }),
    });
    const img2 = (await img2Res.json()).data.image;
    assert.equal(img2Res.status, 201);
    assert.equal(img2.isPrimary, true);

    // Duplicate displayOrder on same listing -> 409
    const dupOrderRes = await fetch(`${baseUrl}/api/crops/${listing.listingId}/images`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        imageUrl: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d',
        displayOrder: 1,
      }),
    });
    assert.equal(dupOrderRes.status, 409);

    // Other farmer cannot modify or delete listing images -> 403
    assert.equal(
      (
        await fetch(`${baseUrl}/api/crops/${listing.listingId}/images/${img2.imageId}`, {
          method: 'DELETE',
          headers: { Cookie: otherFarmer.cookie },
        })
      ).status,
      403
    );

    // Deleting primary image promotes remaining image to primary
    const delImg2Res = await fetch(
      `${baseUrl}/api/crops/${listing.listingId}/images/${img2.imageId}`,
      {
        method: 'DELETE',
        headers: { Cookie: owner.cookie },
      }
    );
    assert.equal(delImg2Res.status, 200);

    const detailAfterImgDel = await (
      await fetch(`${baseUrl}/api/crops/${listing.listingId}`)
    ).json();
    assert.equal(detailAfterImgDel.data.crop.images.length, 1);
    assert.equal(detailAfterImgDel.data.crop.images[0].imageId, img1.imageId);
    assert.equal(detailAfterImgDel.data.crop.images[0].isPrimary, true);

    // Create unreferenced listing and delete it cleanly -> 200
    const tempCropRes = await fetch(`${baseUrl}/api/crops`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        categoryId: cat.categoryId,
        cropName: 'Temp Ginger',
        description: 'Temporary listing to test delete.',
        pricePerUnit: 80,
        unit: 'kg',
        minOrderQty: 5,
        availableQty: 50,
        harvestDate: '2026-11-12',
      }),
    });
    const tempListingId = (await tempCropRes.json()).data.crop.listingId;
    assert.equal(
      (
        await fetch(`${baseUrl}/api/crops/${tempListingId}`, {
          method: 'DELETE',
          headers: { Cookie: owner.cookie },
        })
      ).status,
      200
    );
    assert.equal((await fetch(`${baseUrl}/api/crops/${tempListingId}`)).status, 404);

    // Referenced listing by order_items cannot be deleted -> 409 Conflict
    const prisma = getPrisma();
    const order = await prisma.order.create({
      data: {
        orderNumber: `TEST-ORD-${TEST_RUN_ID}`,
        buyerId: buyer.user.userId,
        deliveryRecipientName: 'Test Buyer',
        deliveryPhone: '+91 99999 00000',
        deliveryLine1: '123 Market Road',
        deliveryCity: 'Mumbai',
        deliveryState: 'Maharashtra',
        deliveryPostalCode: '400001',
        farmerOrders: {
          create: {
            farmerId: owner.user.userId,
            subOrderCode: `TEST-SUB-${TEST_RUN_ID}`,
            orderItems: {
              create: {
                listingId: listing.listingId,
                cropNameSnapshot: listing.cropName,
                unitSnapshot: listing.unit,
                unitPriceSnapshot: listing.pricePerUnit,
                quantity: 5,
              },
            },
          },
        },
      },
      select: { orderId: true },
    });
    createdOrderIds.push(order.orderId);

    const deleteReferencedRes = await fetch(
      `${baseUrl}/api/crops/${listing.listingId}`,
      {
        method: 'DELETE',
        headers: { Cookie: owner.cookie },
      }
    );
    assert.equal(deleteReferencedRes.status, 409);
    assert.equal((await deleteReferencedRes.json()).error.code, 'CONFLICT');
  });
});
