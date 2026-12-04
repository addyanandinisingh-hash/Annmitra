import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { disconnectPrisma } from '../src/lib/prisma.js';
import { validate } from '../src/middleware/validate.js';
import { errorHandler, notFoundHandler } from '../src/middleware/errorHandler.js';
import { ConflictError } from '../src/utils/appError.js';
import { sendSuccess } from '../src/utils/apiResponse.js';

after(async () => {
  await disconnectPrisma();
});

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('GET /api/health returns service status', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'annmitra-backend');
    assert.ok(typeof body.timestamp === 'string');
  });
});

test('GET /api/health/db reflects database connectivity', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health/db`);
    const body = await res.json();

    if (process.env.DATABASE_URL) {
      assert.equal(res.status, 200);
      assert.deepEqual(body, {
        status: 'ok',
        database: 'connected',
      });
    } else {
      assert.equal(res.status, 503);
      assert.deepEqual(body, {
        status: 'error',
        database: 'disconnected',
      });
    }
  });
});

test('unknown routes return standardized 404 JSON error', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/non-existent-route`);
    const body = await res.json();

    assert.equal(res.status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.match(body.error.message, /Route not found/);
  });
});

test('malformed JSON body returns 400 INVALID_JSON', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken": ',
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_JSON');
  });
});

test('validate middleware parses valid body/query/params and rejects invalid input', async () => {
  const testApp = express();
  testApp.use(express.json());

  const schema = {
    params: z.object({ id: z.coerce.number().int().positive() }),
    query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
    body: z.object({ cropName: z.string().trim().min(2) }),
  };

  testApp.post('/items/:id', validate(schema), (req, res) => {
    return sendSuccess(res, req.validated, { statusCode: 201, message: 'Validated' });
  });

  testApp.get('/conflict', () => {
    throw new ConflictError('Duplicate crop');
  });

  testApp.get('/prisma-p2002', (_req, _res, next) => {
    const err = new Error('Unique constraint');
    err.code = 'P2002';
    err.meta = { target: ['email'] };
    next(err);
  });

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);

  await withServer(testApp, async (baseUrl) => {
    const okRes = await fetch(`${baseUrl}/items/42?page=2`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cropName: '  Tomato  ' }),
    });
    const okBody = await okRes.json();

    assert.equal(okRes.status, 201);
    assert.equal(okBody.success, true);
    assert.equal(okBody.message, 'Validated');
    assert.deepEqual(okBody.data, {
      params: { id: 42 },
      query: { page: 2 },
      body: { cropName: 'Tomato' },
    });

    const badRes = await fetch(`${baseUrl}/items/abc?page=0`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cropName: 'A' }),
    });
    const badBody = await badRes.json();

    assert.equal(badRes.status, 400);
    assert.equal(badBody.success, false);
    assert.equal(badBody.error.code, 'VALIDATION_ERROR');
    assert.equal(badBody.error.details.length, 3);

    const conflictRes = await fetch(`${baseUrl}/conflict`);
    const conflictBody = await conflictRes.json();
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictBody.error.code, 'CONFLICT');

    const prismaRes = await fetch(`${baseUrl}/prisma-p2002`);
    const prismaBody = await prismaRes.json();
    assert.equal(prismaRes.status, 409);
    assert.equal(prismaBody.error.code, 'CONFLICT');
    assert.deepEqual(prismaBody.error.details, { fields: ['email'] });
  });
});
