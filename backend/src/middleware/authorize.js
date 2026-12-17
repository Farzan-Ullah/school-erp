import { forbidden } from '../utils/AppError.js';

export function authorize(...requiredPermissions) {
  return function checkPermissions(req, _res, next) {
    if (!req.user || !Array.isArray(req.permissions)) {
      return next(forbidden('Permission context not initialized'));
    }
    const granted = new Set(req.permissions);
    const hasAll = requiredPermissions.every((perm) => granted.has(perm));
    if (!hasAll) {
      return next(
        forbidden(`Missing required permission: ${requiredPermissions.join(', ')}`, 'INSUFFICIENT_PERMISSIONS')
      );
    }
    return next();
  };
}

export function authorizeAny(...permissions) {
  return function checkAnyPermission(req, _res, next) {
    if (!req.user || !Array.isArray(req.permissions)) {
      return next(forbidden('Permission context not initialized'));
    }
    const granted = new Set(req.permissions);
    const hasOne = permissions.some((perm) => granted.has(perm));
    if (!hasOne) {
      return next(
        forbidden(`Requires one of: ${permissions.join(', ')}`, 'INSUFFICIENT_PERMISSIONS')
      );
    }
    return next();
  };
}

export function authorizePlatformRole(...allowedRoles) {
  return function checkPlatformRole(req, _res, next) {
    if (!req.platformUser || !allowedRoles.includes(req.platformUser.role)) {
      return next(forbidden('Insufficient platform role', 'INSUFFICIENT_PLATFORM_ROLE'));
    }
    return next();
  };
}
