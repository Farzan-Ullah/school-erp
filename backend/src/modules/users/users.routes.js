import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { withTransaction } from '../../database/withTransaction.js';
import { User } from './user.model.js';
import { SchoolMembership } from './schoolMembership.model.js';
import { Role } from '../roles/role.model.js';
import { UserRole } from '../roles/userRole.model.js';
import { hashPassword } from '../../utils/crypto.js';
import { badRequest, notFound } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { recordTenantAudit } from '../../services/audit.service.js';

const router = Router();

const createUserSchema = z.object({
  firstName: z.string().min(1).max(60),
  lastName: z.string().max(60).optional().default(''),
  email: z.string().email().transform((v) => v.trim().toLowerCase()),
  phone: z.string().max(25).optional().default(''),
  password: z.string().min(8),
  roleIds: z.array(z.string().min(12)).min(1)
});

const updateUserRolesSchema = z.object({
  roleIds: z.array(z.string().min(12)).min(1)
});

const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended'])
});

router.use(requireActiveTenant, authenticateTenant);

router.get(
  '/users',
  authorize('roles_users:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const membershipRepo = new TenantRepository(SchoolMembership, req.tenant._id);
    const userRoleRepo = new TenantRepository(UserRole, req.tenant._id);

    const { items: memberships, meta } = await membershipRepo.paginate(
      {},
      { page, limit, populate: { path: 'userId', select: 'firstName lastName email phone isActive lastLoginAt' } }
    );

    const userIds = memberships.map((m) => m.userId?._id).filter(Boolean);
    const allUserRoles = userIds.length
      ? await userRoleRepo.find(
          { userId: { $in: userIds } },
          { limit: 500, populate: { path: 'roleId', select: 'name slug' } }
        )
      : [];

    const rolesByUser = new Map();
    for (const ur of allUserRoles) {
      const key = String(ur.userId);
      if (!rolesByUser.has(key)) rolesByUser.set(key, []);
      if (ur.roleId) rolesByUser.get(key).push({ id: ur.roleId._id, name: ur.roleId.name, slug: ur.roleId.slug });
    }

    const enriched = memberships.map((m) => ({
      membershipId: m._id,
      status: m.status,
      joinedAt: m.joinedAt,
      user: m.userId,
      roles: m.userId ? rolesByUser.get(String(m.userId._id)) || [] : []
    }));

    return sendSuccess(res, { data: enriched, meta });
  })
);

router.post(
  '/users',
  authorize('roles_users:create'),
  validate({ body: createUserSchema }),
  asyncHandler(async (req, res) => {
    const roleRepo = new TenantRepository(Role, req.tenant._id);
    const roles = await roleRepo.find({ _id: { $in: req.body.roleIds }, isActive: true }, { limit: 50 });
    if (roles.length !== req.body.roleIds.length) {
      throw badRequest('One or more roleIds are invalid for this school');
    }

    const result = await withTransaction(async (session) => {
      let user = await User.findOne({ email: req.body.email }).session(session || null);
      if (!user) {
        const passwordHash = await hashPassword(req.body.password);
        const [created] = await User.create(
          [
            {
              firstName: req.body.firstName.trim(),
              lastName: req.body.lastName.trim(),
              email: req.body.email,
              phone: req.body.phone,
              passwordHash
            }
          ],
          session ? { session } : undefined
        );
        user = created;
      }

      const membershipRepo = new TenantRepository(SchoolMembership, req.tenant._id);
      const existingMembership = await membershipRepo.findOne({ userId: user._id }, { session });
      if (existingMembership) {
        throw badRequest('User is already a member of this school');
      }

      const membership = await membershipRepo.create(
        {
          userId: user._id,
          status: 'active',
          invitedBy: req.user._id
        },
        session
      );

      const userRoleRepo = new TenantRepository(UserRole, req.tenant._id);
      await userRoleRepo.create(
        roles.map((r) => ({ userId: user._id, roleId: r._id, assignedBy: req.user._id })),
        session
      );

      return { user, membership };
    });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'roles_users',
      action: 'user_added',
      entityType: 'User',
      entityId: result.user._id,
      after: { email: result.user.email, roleIds: req.body.roleIds },
      req
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'School user created',
      data: {
        id: result.user._id,
        firstName: result.user.firstName,
        lastName: result.user.lastName,
        email: result.user.email,
        roles: roles.map((r) => ({ id: r._id, name: r.name, slug: r.slug }))
      }
    });
  })
);

router.patch(
  '/users/:id/roles',
  authorize('roles_users:update'),
  validate({ body: updateUserRolesSchema }),
  asyncHandler(async (req, res) => {
    const membershipRepo = new TenantRepository(SchoolMembership, req.tenant._id);
    const membership = await membershipRepo.findOne({ userId: req.params.id });
    if (!membership) throw notFound('User membership not found in this school');

    const roleRepo = new TenantRepository(Role, req.tenant._id);
    const roles = await roleRepo.find({ _id: { $in: req.body.roleIds }, isActive: true }, { limit: 50 });
    if (roles.length !== req.body.roleIds.length) {
      throw badRequest('One or more roleIds are invalid for this school');
    }

    await UserRole.deleteMany({ tenantId: req.tenant._id, userId: req.params.id });
    const userRoleRepo = new TenantRepository(UserRole, req.tenant._id);
    await userRoleRepo.create(
      roles.map((r) => ({ userId: req.params.id, roleId: r._id, assignedBy: req.user._id }))
    );

    return sendSuccess(res, {
      message: 'User roles updated',
      data: { userId: req.params.id, roles: roles.map((r) => ({ id: r._id, name: r.name, slug: r.slug })) }
    });
  })
);

router.patch(
  '/users/:id/status',
  authorize('roles_users:manage'),
  validate({ body: updateUserStatusSchema }),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user._id) && req.body.status === 'suspended') {
      throw badRequest('You cannot suspend your own account');
    }
    const membershipRepo = new TenantRepository(SchoolMembership, req.tenant._id);
    const membership = await membershipRepo.findOne({ userId: req.params.id });
    if (!membership) throw notFound('User membership not found in this school');

    const updated = await membershipRepo.updateOneById(membership._id, {
      $set: { status: req.body.status }
    });
    return sendSuccess(res, { message: 'User status updated', data: updated });
  })
);

export default router;
