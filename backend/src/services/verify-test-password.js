import bcrypt from 'bcrypt';
import { getPrisma, disconnectPrisma } from '../lib/prisma.js';
import readline from 'node:readline/promises';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

try {
  const password = await rl.question('Enter the latest test password: ');
  const prisma = getPrisma();

  const user = await prisma.user.findUnique({
    where: { userId: 25 },
    select: { passwordHash: true },
  });

  if (!user?.passwordHash) {
    throw new Error('Test account or password hash not found.');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);

  console.log('Password matches stored hash:', matches);
} catch (error) {
  console.error('Verification failed:', error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await disconnectPrisma();
}