import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env, getJwtSecret } from '../src/config/env.js';
import { disconnectPrisma, getPrisma } from '../src/lib/prisma.js';
import { authenticate, authorize } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { sendSuccess } from '../src/utils/apiResponse.js';
import { getAuthCookieOptions } from '../src/utils/authToken.js';

const TEST_RUN_ID = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const createdUserIds = [];
let originalJwtSecret;
let originalSaltRounds;

function makeTestEmail(prefix) {
  return `${prefix}.${TEST_RUN_ID}@annmitra.test`;
}

function extractCookiePair(res, cookieName = 'annmitra_token') {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);

  const match = setCookies.find((entry) => entry.startsWith(`${cookieName}=`));
  assert.ok(match, `Expected Set-Cookie header for ${cookieName}`);

  const [nameValue] = match.split(';');
  return {
    raw: match,
    cookieHeader: nameValue,
    value: nameValue.slice(cookieName.length + 1),
  };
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
        where: {
          userId: { in: createdUserIds },
        },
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

test('POST /api/auth/register creates farmer user, hashes password, and sets HTTP-only cookie', async () => {
  const app = createApp();
  const email = makeTestEmail('farmer');
  const password = 'StrongPassword123!';

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ramesh Patel',
        email,
        password,
        role: 'FARMER',
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data.user.name, 'Ramesh Patel');
    assert.equal(body.data.user.email, email);
    assert.deepEqual(body.data.user.roles, ['FARMER']);
    assert.equal('passwordHash' in body.data.user, false);
    assert.equal('password' in body.data.user, false);

    createdUserIds.push(body.data.user.userId);

    const cookie = extractCookiePair(res);
    assert.match(cookie.raw, /HttpOnly/i);
    assert.match(cookie.raw, /Path=\//i);
    assert.match(cookie.raw, /SameSite=Lax/i);
    assert.ok(cookie.value.length > 20);

    // Verify password is stored hashed (never plaintext) in PostgreSQL
    const prisma = getPrisma();
    const dbUser = await prisma.user.findUnique({
      where: { userId: body.data.user.userId },
      select: { passwordHash: true },
    });
    assert.ok(dbUser?.passwordHash);
    assert.notEqual(dbUser.passwordHash, password);
    assert.match(dbUser.passwordHash, /^\$2[aby]\$/);
  });
});

test('POST /api/auth/register rejects duplicate email registration with 409', async () => {
  const app = createApp();
  const email = makeTestEmail('duplicate');

  await withServer(app, async (baseUrl) => {
    const first = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'First Buyer',
        email,
        password: 'Password123!',
        role: 'BUYER',
      }),
    });
    const firstBody = await first.json();
    assert.equal(first.status, 201);
    createdUserIds.push(firstBody.data.user.userId);

    const second = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate Buyer',
        email: email.toUpperCase(),
        password: 'Password123!',
        role: 'BUYER',
      }),
    });
    const secondBody = await second.json();

    assert.equal(second.status, 409);
    assert.equal(secondBody.success, false);
    assert.equal(secondBody.error.code, 'CONFLICT');
  });
});

test('POST /api/auth/register rejects invalid registration data and ADMIN self-registration', async () => {
  const app = createApp();

  await withServer(app, async (baseUrl) => {
    const invalidRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
        role: 'SUPERUSER',
      }),
    });
    const invalidBody = await invalidRes.json();

    assert.equal(invalidRes.status, 400);
    assert.equal(invalidBody.success, false);
    assert.equal(invalidBody.error.code, 'VALIDATION_ERROR');
    assert.ok(invalidBody.error.details.length >= 4);

    const adminRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin Wannabe',
        email: makeTestEmail('adminblock'),
        password: 'StrongPassword123!',
        role: 'ADMIN',
      }),
    });
    const adminBody = await adminRes.json();

    assert.equal(adminRes.status, 403);
    assert.equal(adminBody.success, false);
    assert.equal(adminBody.error.code, 'FORBIDDEN');
  });
});

test('POST /api/auth/login succeeds with valid credentials and rejects incorrect credentials', async () => {
  const app = createApp();
  const email = makeTestEmail('login');
  const password = 'BuyerPassword123!';

  await withServer(app, async (baseUrl) => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Addya Buyer',
        email,
        password,
        role: 'BUYER',
      }),
    });
    const regBody = await regRes.json();
    assert.equal(regRes.status, 201);
    createdUserIds.push(regBody.data.user.userId);

    // Valid login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const loginBody = await loginRes.json();

    assert.equal(loginRes.status, 200);
    assert.equal(loginBody.success, true);
    assert.equal(loginBody.data.user.email, email);
    assert.deepEqual(loginBody.data.user.roles, ['BUYER']);
    assert.equal('passwordHash' in loginBody.data.user, false);

    const cookie = extractCookiePair(loginRes);
    assert.match(cookie.raw, /HttpOnly/i);

    // Wrong password
    const wrongPassRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'WrongPassword999!' }),
    });
    const wrongPassBody = await wrongPassRes.json();

    assert.equal(wrongPassRes.status, 401);
    assert.equal(wrongPassBody.success, false);
    assert.equal(wrongPassBody.error.code, 'UNAUTHORIZED');
    assert.equal(wrongPassRes.headers.get('set-cookie'), null);

    // Unknown email
    const unknownRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: makeTestEmail('unknown'),
        password,
      }),
    });
    const unknownBody = await unknownRes.json();

    assert.equal(unknownRes.status, 401);
    assert.equal(unknownBody.error.code, 'UNAUTHORIZED');
    assert.equal(unknownBody.error.message, wrongPassBody.error.message);
  });
});

test('GET /api/auth/me requires valid JWT cookie and POST /api/auth/logout clears it', async () => {
  const app = createApp();
  const email = makeTestEmail('session');
  const password = 'SessionPassword123!';

  await withServer(app, async (baseUrl) => {
    // Missing JWT
    const unauthRes = await fetch(`${baseUrl}/api/auth/me`);
    const unauthBody = await unauthRes.json();
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthBody.error.code, 'UNAUTHORIZED');

    // Invalid JWT
    const invalidJwtRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: 'annmitra_token=not.a.valid.jwt' },
    });
    const invalidJwtBody = await invalidJwtRes.json();
    assert.equal(invalidJwtRes.status, 401);
    assert.equal(invalidJwtBody.error.code, 'UNAUTHORIZED');

    // Expired JWT
    const expiredToken = jwt.sign(
      { sub: '999999', email, roles: ['BUYER'] },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `annmitra_token=${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);

    // Register & access /api/auth/me
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Session Kisan',
        email,
        password,
        role: 'FARMER',
      }),
    });
    const regBody = await regRes.json();
    createdUserIds.push(regBody.data.user.userId);
    const cookie = extractCookiePair(regRes);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie.cookieHeader },
    });
    const meBody = await meRes.json();

    assert.equal(meRes.status, 200);
    assert.equal(meBody.success, true);
    assert.equal(meBody.data.user.userId, regBody.data.user.userId);
    assert.equal(meBody.data.user.email, email);
    assert.deepEqual(meBody.data.user.roles, ['FARMER']);
    assert.equal('passwordHash' in meBody.data.user, false);

    // Logout clears cookie
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie.cookieHeader },
    });
    const logoutBody = await logoutRes.json();

    assert.equal(logoutRes.status, 200);
    assert.equal(logoutBody.success, true);
    const cleared = extractCookiePair(logoutRes);
    assert.equal(cleared.value, '');
    assert.match(cleared.raw, /Expires=Thu, 01 Jan 1970/i);

    const afterLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cleared.cookieHeader },
    });
    assert.equal(afterLogoutMe.status, 401);
  });
});

test('authorize middleware enforces FARMER, BUYER, and ADMIN role restrictions', async () => {
  const app = createApp();
  const protectedApp = express();
  protectedApp.use(express.json());
  protectedApp.use(cookieParser());

  protectedApp.get('/rbac/farmer', authenticate, authorize('FARMER'), (req, res) =>
    sendSuccess(res, { area: 'farmer', userId: req.user.userId })
  );
  protectedApp.get('/rbac/buyer', authenticate, authorize('BUYER'), (req, res) =>
    sendSuccess(res, { area: 'buyer', userId: req.user.userId })
  );
  protectedApp.get('/rbac/admin', authenticate, authorize('ADMIN'), (req, res) =>
    sendSuccess(res, { area: 'admin', userId: req.user.userId })
  );
  protectedApp.get(
    '/rbac/farmer-or-admin',
    authenticate,
    authorize('FARMER', 'ADMIN'),
    (req, res) => sendSuccess(res, { area: 'farmer-or-admin' })
  );
  protectedApp.use(errorHandler);

  let farmerCookie;
  let buyerCookie;

  await withServer(app, async (baseUrl) => {
    const fRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'RBAC Farmer',
        email: makeTestEmail('rbac-farmer'),
        password: 'Password123!',
        role: 'FARMER',
      }),
    });
    const fBody = await fRes.json();
    createdUserIds.push(fBody.data.user.userId);
    farmerCookie = extractCookiePair(fRes).cookieHeader;

    const bRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'RBAC Buyer',
        email: makeTestEmail('rbac-buyer'),
        password: 'Password123!',
        role: 'BUYER',
      }),
    });
    const bBody = await bRes.json();
    createdUserIds.push(bBody.data.user.userId);
    buyerCookie = extractCookiePair(bRes).cookieHeader;
  });

  await withServer(protectedApp, async (baseUrl) => {
    // Farmer allowed on FARMER & FARMER|ADMIN, forbidden on BUYER & ADMIN
    assert.equal(
      (await fetch(`${baseUrl}/rbac/farmer`, { headers: { Cookie: farmerCookie } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/rbac/farmer-or-admin`, { headers: { Cookie: farmerCookie } }))
        .status,
      200
    );
    const fBuyerRes = await fetch(`${baseUrl}/rbac/buyer`, {
      headers: { Cookie: farmerCookie },
    });
    assert.equal(fBuyerRes.status, 403);
    assert.equal((await fBuyerRes.json()).error.code, 'FORBIDDEN');

    assert.equal(
      (await fetch(`${baseUrl}/rbac/admin`, { headers: { Cookie: farmerCookie } })).status,
      403
    );

    // Buyer allowed on BUYER, forbidden on FARMER & ADMIN
    assert.equal(
      (await fetch(`${baseUrl}/rbac/buyer`, { headers: { Cookie: buyerCookie } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/rbac/farmer`, { headers: { Cookie: buyerCookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/rbac/admin`, { headers: { Cookie: buyerCookie } })).status,
      403
    );
  });
});

test('cookie security and JWT secret fail closed cleanly across environments', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevCookieSecure = process.env.COOKIE_SECURE;
  const prevJwtSecret = process.env.JWT_SECRET;
  const prevEnvJwtSecret = env.jwtSecret;

  try {
    delete process.env.COOKIE_SECURE;
    process.env.NODE_ENV = 'development';
    assert.equal(getAuthCookieOptions().httpOnly, true);
    assert.equal(getAuthCookieOptions().secure, false);

    process.env.NODE_ENV = 'production';
    assert.equal(getAuthCookieOptions().httpOnly, true);
    assert.equal(getAuthCookieOptions().secure, true);

    delete process.env.JWT_SECRET;
    env.jwtSecret = '';
    assert.throws(() => getJwtSecret(), /JWT_SECRET is missing/);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    if (prevCookieSecure === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = prevCookieSecure;

    if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwtSecret;

    env.jwtSecret = prevEnvJwtSecret;
  }
});
