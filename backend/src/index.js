import { createApp } from './app.js';
import { assertRequiredEnv, env } from './config/env.js';
import { disconnectPrisma } from './lib/prisma.js';

assertRequiredEnv();

const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`Annmitra backend listening on http://localhost:${env.port}`);
});

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(`Received ${signal}. Closing Annmitra backend...`);

  server.close(async (closeError) => {
    try {
      await disconnectPrisma();
    } catch (disconnectError) {
      console.error('Error disconnecting Prisma client:', disconnectError.message);
    }

    if (closeError) {
      console.error('Error closing HTTP server:', closeError.message);
      process.exit(1);
    }

    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
