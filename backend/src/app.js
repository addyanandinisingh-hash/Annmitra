import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import authRouter from './routes/auth.routes.js';
import addressRouter from './routes/address.routes.js';
import categoryRouter from './routes/category.routes.js';
import cropRouter from './routes/crop.routes.js';
import healthRouter from './routes/health.routes.js';
import orderRouter from './routes/order.routes.js';
import userRouter from './routes/user.routes.js';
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
  app.use(cookieParser());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/users', userRouter);
  app.use('/api/addresses', addressRouter);
  app.use('/api/categories', categoryRouter);
  app.use('/api/crops', cropRouter);
  app.use('/api/orders', orderRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
