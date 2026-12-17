import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { PlatformUser } from '../modules/platform/platformUser.model.js';
import { User } from '../modules/users/user.model.js';
import { SchoolMembership } from '../modules/users/schoolMembership.model.js';
import { UserRole } from '../modules/roles/userRole.model.js';
import { Role } from '../modules/roles/role.model.js';
import { forbidden, unauthorized } from '../utils/AppError.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export async function authenticatePlatform(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(unauthorized('Platform authentication token required'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.PLATFORM_JWT_ACCESS_SECRET);
    } catch {
      return next(unauthorized('Invalid or expired platform token', 'INVALID_TOKEN'));
    }

    if (decoded.realm !== 'platform') {
      return next(forbidden('Token realm mismatch', 'REALM_MISMATCH'));
    }

    const platformUser = await PlatformUser.findById(decoded.sub).lean();
    if (!platformUser || !platformUser.isActive) {
      return next(unauthorized('Platform user account inactive or not found'));
    }
    if (decoded.tokenVersion !== platformUser.tokenVersion) {
      return next(unauthorized('Session has been revoked', 'TOKEN_REVOKED'));
    }

    req.platformUser = platformUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function authenticateTenant(req, _res, next) {
  try {
    if (!req.tenant) {
      return next(forbidden('Tenant context is missing', 'TENANT_CONTEXT_REQUIRED'));
    }

    const token = extractBearerToken(req);
    if (!token) {
      return next(unauthorized('Authentication token required'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    } catch {
      return next(unauthorized('Invalid or expired access token', 'INVALID_TOKEN'));
    }

    if (decoded.realm !== 'tenant') {
      return next(forbidden('Token realm mismatch', 'REALM_MISMATCH'));
    }

    // Strict verification: JWT tenantId MUST match resolved subdomain tenant._id
    if (String(decoded.tenantId) !== String(req.tenant._id)) {
      return next(forbidden('Cross-tenant token rejected', 'CROSS_TENANT_FORBIDDEN'));
    }

    const user = await User.findById(decoded.sub).lean();
    if (!user || !user.isActive) {
      return next(unauthorized('User account inactive or not found'));
    }
    if (decoded.tokenVersion !== user.tokenVersion) {
      return next(unauthorized('Session has been revoked', 'TOKEN_REVOKED'));
    }

    const membership = await SchoolMembership.findOne({
      tenantId: req.tenant._id,
      userId: user._id,
      status: 'active'
    }).lean();

    if (!membership) {
      return next(forbidden('No active membership for this school', 'MEMBERSHIP_REQUIRED'));
    }

    const userRoles = await UserRole.find({
      tenantId: req.tenant._id,
      userId: user._id
    }).lean();

    const roleIds = userRoles.map((ur) => ur.roleId);
    const roles = roleIds.length
      ? await Role.find({
          tenantId: req.tenant._id,
          _id: { $in: roleIds },
          isActive: true
        }).lean()
      : [];

    const permissionSet = new Set();
    for (const role of roles) {
      for (const perm of role.permissions || []) {
        permissionSet.add(perm);
      }
    }

    req.user = user;
    req.membership = membership;
    req.roles = roles;
    req.permissions = Array.from(permissionSet);
    return next();
  } catch (err) {
    return next(err);
  }
}
