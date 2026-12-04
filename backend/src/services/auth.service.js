import bcrypt from 'bcrypt';
import { RoleName } from '../../generated/prisma/enums.ts';
import { env } from '../config/env.js';
import { getPrisma } from '../lib/prisma.js';
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from '../utils/appError.js';

const PUBLIC_REGISTRATION_ROLES = new Set([RoleName.FARMER, RoleName.BUYER]);

// Dummy bcrypt hash used to keep failed login timing consistent when user does not exist.
const DUMMY_PASSWORD_HASH =
  '$2b$10$CwTycUXWue0Thq9StjUM0uJ8hG2P7h5m7T8s7M7n5v3B8l2K1q9W6';

const safeUserSelect = {
  userId: true,
  fullName: true,
  email: true,
  phone: true,
  isActive: true,
  createdAt: true,
  userRoles: {
    select: {
      assignedAt: true,
      role: {
        select: {
          roleId: true,
          roleName: true,
        },
      },
    },
  },
};

/**
 * Formats a Prisma user record into a safe public response object (never exposes passwordHash).
 */
export function sanitizeUser(user) {
  return {
    userId: user.userId,
    name: user.fullName,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone ?? null,
    isActive: user.isActive,
    createdAt: user.createdAt,
    roles: (user.userRoles || []).map((entry) => entry.role.roleName),
  };
}

/**
 * Registers a new user with a hashed password and safely assigned FARMER or BUYER role.
 */
export async function registerUser({ name, email, password, role }) {
  if (!PUBLIC_REGISTRATION_ROLES.has(role)) {
    throw new ForbiddenError('Public registration as ADMIN is not allowed');
  }

  const prisma = getPrisma();
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { userId: true },
  });

  if (existingUser) {
    throw new ConflictError('An account with this email already exists');
  }

  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS) || env.bcryptSaltRounds;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  const createdUser = await prisma.$transaction(async (tx) => {
    const roleRecord = await tx.role.upsert({
      where: { roleName: role },
      update: {},
      create: { roleName: role },
      select: { roleId: true },
    });

    const user = await tx.user.create({
      data: {
        fullName: name.trim(),
        email: normalizedEmail,
        passwordHash,
      },
      select: { userId: true },
    });

    await tx.userRole.create({
      data: {
        userId: user.userId,
        roleId: roleRecord.roleId,
      },
    });

    return tx.user.findUniqueOrThrow({
      where: { userId: user.userId },
      select: safeUserSelect,
    });
  });

  return sanitizeUser(createdUser);
}

/**
 * Authenticates a user by email and password.
 */
export async function loginUser({ email, password }) {
  const prisma = getPrisma();
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      ...safeUserSelect,
      passwordHash: true,
    },
  });

  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw new UnauthorizedError('Invalid email or password');
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!user.isActive) {
    throw new ForbiddenError('Account is deactivated');
  }

  return sanitizeUser(user);
}

/**
 * Retrieves an active authenticated user by ID.
 */
export async function getAuthenticatedUser(userId) {
  const prisma = getPrisma();

  const user = await prisma.user.findUnique({
    where: { userId },
    select: safeUserSelect,
  });

  if (!user) {
    throw new UnauthorizedError('Authenticated user not found');
  }

  if (!user.isActive) {
    throw new ForbiddenError('Account is deactivated');
  }

  return sanitizeUser(user);
}
