import { Router } from 'express';
import { checkDatabaseHealth } from '../lib/prisma.js';

const healthRouter = Router();

// Basic backend health check
healthRouter.get('/', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'annmitra-backend',
    timestamp: new Date().toISOString(),
  });
});

// PostgreSQL connection health check
healthRouter.get('/db', async (_req, res) => {
  try {
    await checkDatabaseHealth();

    res.status(200).json({
      status: 'ok',
      database: 'connected',
    });
  } catch (error) {
    console.error('Database health check failed:', error.message);

    res.status(503).json({
      status: 'error',
      database: 'disconnected',
    });
  }
});

export default healthRouter;
