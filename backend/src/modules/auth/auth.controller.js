import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  changeTenantUserPassword,
  loginTenantUser,
  logoutTenantUser,
  requestTenantPasswordReset,
  resetTenantPassword,
  rotateTenantRefreshToken
} from './auth.service.js';

export const login = asyncHandler(async (req, res) => {
  const result = await loginTenantUser({
    tenant: req.tenant,
    email: req.body.email,
    password: req.body.password,
    req
  });
  return sendSuccess(res, { message: 'Login successful', data: result });
});

export const refresh = asyncHandler(async (req, res) => {
  const tokens = await rotateTenantRefreshToken({
    tenant: req.tenant,
    rawRefreshToken: req.body.refreshToken,
    req
  });
  return sendSuccess(res, { message: 'Token refreshed', data: tokens });
});

export const logout = asyncHandler(async (req, res) => {
  await logoutTenantUser({
    tenant: req.tenant,
    rawRefreshToken: req.body?.refreshToken,
    user: req.user,
    req
  });
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await requestTenantPasswordReset({
    tenant: req.tenant,
    email: req.body.email
  });
  return sendSuccess(res, { message: 'If the email is registered, a reset link has been generated', data: result });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await resetTenantPassword({
    tenant: req.tenant,
    token: req.body.token,
    newPassword: req.body.newPassword,
    req
  });
  return sendSuccess(res, { message: 'Password has been reset successfully' });
});

export const changePassword = asyncHandler(async (req, res) => {
  await changeTenantUserPassword({
    tenant: req.tenant,
    userId: req.user._id,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    req
  });
  return sendSuccess(res, { message: 'Password updated successfully' });
});

export const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Profile retrieved',
    data: {
      user: {
        id: req.user._id,
        firstName: req.user.firstName,
        lastName: req.user.lastName,
        email: req.user.email,
        phone: req.user.phone,
        avatarUrl: req.user.avatarUrl
      },
      tenant: {
        id: req.tenant._id,
        name: req.tenant.name,
        subdomain: req.tenant.subdomain,
        status: req.tenant.status,
        logoUrl: req.tenant.logoUrl,
        branding: req.tenant.branding
      },
      roles: req.roles.map((r) => ({ id: r._id, name: r.name, slug: r.slug })),
      permissions: req.permissions
    }
  });
});

export const permissions = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Permissions retrieved',
    data: {
      roles: req.roles.map((r) => ({ id: r._id, name: r.name, slug: r.slug })),
      permissions: req.permissions
    }
  });
});
