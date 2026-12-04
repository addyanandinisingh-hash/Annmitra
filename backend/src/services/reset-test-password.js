
import bcrypt from 'bcrypt';
import { getPrisma, disconnectPrisma } from '../lib/prisma.js';
import { env } from '../config/env.js';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const rl = readline.createInterface({ input, output });

async function main() {
  const password = await rl.question('Enter a NEW test-account password: ');

  if (password.length < 8) {
    throw new Error('Password must contain at least 8 characters.');
  }

  const prisma = getPrisma();
  const passwordHash = await bcrypt.hash(
    password,
    Number(process.env.BCRYPT_SALT_ROUNDS) || env.bcryptSaltRounds
  );

  const result = await prisma.user.updateMany({
    where: {
      userId: 25,
      email: 'annmitra.test2026@example.com',
      isActive: true,
    },
    data: { passwordHash },
  });

  if (result.count !== 1) {
    throw new Error('Expected exactly one active test account; no password was changed.');
  }

  console.log('Test account password updated successfully.');
}

try {
  await main();
} catch (error) {
  console.error('Password reset failed:', error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await disconnectPrisma();
}
