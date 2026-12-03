import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import healthRouter from './routes/health.routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

/**
 * Creates and configures the Annmitra Express application.
 */
export function createApp({ corsOrigin = env.frontendUrl } = {}) {
  const app = express();

  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
