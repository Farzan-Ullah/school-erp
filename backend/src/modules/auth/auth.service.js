import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { User } from '../users/user.model.js';
import { SchoolMembership } from '../users/schoolMembership.model.js';
import { UserRole } from '../roles/userRole.model.js';
import { Role } from '../roles/role.model.js';
import { RefreshToken } from './refreshToken.model.js';
import { PasswordResetToken } from './passwordResetToken.model.js';
import { LoginAttempt } from './loginAttempt.model.js';
import { generateOpaqueToken, hashPassword, sha256, verifyPassword } from '../../utils/crypto.js';
import { badRequest, forbidden, unauthorized } from '../../utils/AppError.js';
import { recordTenantAudit } from '../../services/audit.service.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

function parseDurationMs(expr) {
  const match = /^(\d+)([smhd])$/.exec(String(expr));
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const val = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return val * multipliers[unit];
}

export function signTenantAccessToken({ user, tenantId }) {
  return jwt.sign(
    {
      sub: String(user._id),
      tenantId: String(tenantId),
      realm: 'tenant',
      tokenVersion: user.tokenVersion
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

async function issueTokenPair({ user, tenantId, familyId = crypto.randomUUID(), req = null }) {
  const accessToken = signTenantAccessToken({ user, tenantId });
  const rawRefresh = generateOpaqueToken(40);
  const tokenHash = sha256(rawRefresh);
  const expiresAt = new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRES_IN));

  await RefreshToken.create({
    userId: user._id,
    userModel: 'User',
    tenantId,
    tokenHash,
    familyId,
    expiresAt,
    ipAddress: req?.ip || '',
    userAgent: req?.headers?.['user-agent'] || ''
  });

  return { accessToken, refreshToken: rawRefresh, expiresAt };
}

export async function getUserTenantPermissions(tenantId, userId) {
  const userRoles = await UserRole.find({ tenantId, userId }).lean();
  const roleIds = userRoles.map((ur) => ur.roleId);
  const roles = roleIds.length
    ? await Role.find({ tenantId, _id: { $in: roleIds }, isActive: true }).lean()
    : [];
  const permissions = Array.from(new Set(roles.flatMap((r) => r.permissions || [])));
  return {
    roles: roles.map((r) => ({ id: r._id, name: r.name, slug: r.slug })),
    permissions
  };
}

export async function loginTenantUser({ tenant, email, password, req }) {
  const windowStart = new Date(Date.now() - LOCKOUT_WINDOW_MS);
  const recentFailures = await LoginAttempt.countDocuments({
    identifier: email,
    tenantId: tenant._id,
    success: false,
    attemptedAt: { $gte: windowStart }
  });

  if (recentFailures >= MAX_FAILED_ATTEMPTS) {
    throw forbidden('Too many failed login attempts. Try again after 15 minutes.', 'ACCOUNT_LOCKED');
  }

  const user = await User.findOne({ email });
  if (!user || !user.isActive) {
    await LoginAttempt.create({
      identifier: email,
      tenantId: tenant._id,
      ipAddress: req?.ip || '',
      success: false,
      reason: 'USER_NOT_FOUND_OR_INACTIVE'
    });
    throw unauthorized('Invalid email or password');
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);
  if (!passwordValid) {
    await LoginAttempt.create({
      identifier: email,
      tenantId: tenant._id,
      ipAddress: req?.ip || '',
      success: false,
      reason: 'INVALID_PASSWORD'
    });
    throw unauthorized('Invalid email or password');
  }

  const membership = await SchoolMembership.findOne({
    tenantId: tenant._id,
    userId: user._id,
    status: 'active'
  }).lean();

  if (!membership) {
    await LoginAttempt.create({
      identifier: email,
      tenantId: tenant._id,
      ipAddress: req?.ip || '',
      success: false,
      reason: 'NO_TENANT_MEMBERSHIP'
    });
    throw forbidden('You do not have active access to this school', 'MEMBERSHIP_REQUIRED');
  }

  await LoginAttempt.create({
    identifier: email,
    tenantId: tenant._id,
    ipAddress: req?.ip || '',
    success: true
  });

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueTokenPair({ user, tenantId: tenant._id, req });
  const { roles, permissions } = await getUserTenantPermissions(tenant._id, user._id);

  await recordTenantAudit({
    tenantId: tenant._id,
    actorUserId: user._id,
    module: 'auth',
    action: 'login',
    entityType: 'User',
    entityId: user._id,
    req
  });

  return {
    ...tokens,
    user: {
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatarUrl: user.avatarUrl
    },
    tenant: {
      id: tenant._id,
      name: tenant.name,
      subdomain: tenant.subdomain,
      status: tenant.status,
      logoUrl: tenant.logoUrl,
      branding: tenant.branding
    },
    roles,
    permissions
  };
}

export async function rotateTenantRefreshToken({ tenant, rawRefreshToken, req }) {
  const tokenHash = sha256(rawRefreshToken);
  const existing = await RefreshToken.findOne({
    tokenHash,
    userModel: 'User'
  });

  if (!existing) {
    throw unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }

  if (String(existing.tenantId) !== String(tenant._id)) {
    throw forbidden('Cross-tenant refresh token rejected', 'CROSS_TENANT_FORBIDDEN');
  }

  // Reuse detection: if token was already revoked, revoke entire family!
  if (existing.revokedAt) {
    await RefreshToken.updateMany(
      { familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw unauthorized('Refresh token reuse detected. Session revoked.', 'TOKEN_REUSE_DETECTED');
  }

  if (existing.expiresAt <= new Date()) {
    throw unauthorized('Refresh token expired', 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await User.findById(existing.userId);
  if (!user || !user.isActive) {
    throw unauthorized('User inactive');
  }

  const membership = await SchoolMembership.findOne({
    tenantId: tenant._id,
    userId: user._id,
    status: 'active'
  }).lean();
  if (!membership) {
    throw forbidden('School membership inactive');
  }

  const newTokens = await issueTokenPair({
    user,
    tenantId: tenant._id,
    familyId: existing.familyId,
    req
  });

  existing.revokedAt = new Date();
  existing.replacedByTokenHash = sha256(newTokens.refreshToken);
  await existing.save();

  return newTokens;
}

export async function logoutTenantUser({ tenant, rawRefreshToken, user, req }) {
  if (rawRefreshToken) {
    const tokenHash = sha256(rawRefreshToken);
    const existing = await RefreshToken.findOne({ tokenHash, tenantId: tenant._id });
    if (existing) {
      await RefreshToken.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }
  }
  if (user) {
    await recordTenantAudit({
      tenantId: tenant._id,
      actorUserId: user._id,
      module: 'auth',
      action: 'logout',
      entityType: 'User',
      entityId: user._id,
      req
    });
  }
}

export async function requestTenantPasswordReset({ tenant, email }) {
  const user = await User.findOne({ email, isActive: true }).lean();
  if (!user) {
    return { sent: true };
  }
  const membership = await SchoolMembership.findOne({
    tenantId: tenant._id,
    userId: user._id,
    status: 'active'
  }).lean();
  if (!membership) {
    return { sent: true };
  }

  const rawToken = generateOpaqueToken(32);
  await PasswordResetToken.create({
    userId: user._id,
    userModel: 'User',
    tenantId: tenant._id,
    tokenHash: sha256(rawToken),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000)
  });

  // In non-production tests/dev, return resetToken for verification; in production dispatch via email worker
  return process.env.NODE_ENV === 'production'
    ? { sent: true }
    : { sent: true, resetToken: rawToken };
}

export async function resetTenantPassword({ tenant, token, newPassword, req }) {
  const tokenHash = sha256(token);
  const resetRecord = await PasswordResetToken.findOne({
    tokenHash,
    userModel: 'User',
    tenantId: tenant._id,
    usedAt: null,
    expiresAt: { $gt: new Date() }
  });

  if (!resetRecord) {
    throw badRequest('Invalid or expired password reset token', null, 'INVALID_RESET_TOKEN');
  }

  const user = await User.findById(resetRecord.userId);
  if (!user || !user.isActive) {
    throw badRequest('Account not available');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion += 1;
  await user.save();

  resetRecord.usedAt = new Date();
  await resetRecord.save();

  await RefreshToken.updateMany(
    { userId: user._id, tenantId: tenant._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  await recordTenantAudit({
    tenantId: tenant._id,
    actorUserId: user._id,
    module: 'auth',
    action: 'password_reset',
    entityType: 'User',
    entityId: user._id,
    req
  });
}

export async function changeTenantUserPassword({ tenant, userId, currentPassword, newPassword, req }) {
  const user = await User.findById(userId);
  if (!user) throw unauthorized('User not found');

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw badRequest('Current password is incorrect', null, 'INVALID_CURRENT_PASSWORD');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion += 1;
  await user.save();

  await RefreshToken.updateMany(
    { userId: user._id, tenantId: tenant._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  await recordTenantAudit({
    tenantId: tenant._id,
    actorUserId: user._id,
    module: 'auth',
    action: 'change_password',
    entityType: 'User',
    entityId: user._id,
    req
  });
}
