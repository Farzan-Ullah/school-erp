import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Role } from './role.model.js';
import { Permission } from './permission.model.js';
import { UserRole } from './userRole.model.js';
import { ALL_PERMISSION_CODES } from './permissionCatalog.js';
import { seedDefaultRoles } from '../../services/schoolSeed.service.js';
import { badRequest, conflict, notFound } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { recordTenantAudit } from '../../services/audit.service.js';

const router = Router();

const createRoleSchema = z.object({
  name: z.string().min(2).max(60),
  slug: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_]+$/i)
    .optional(),
  description: z.string().max(250).optional().default(''),
  permissions: z.array(z.string()).min(1)
});

const updateRoleSchema = z.object({
  name: z.string().min(2).max(60).optional(),
  description: z.string().max(250).optional(),
  permissions: z.array(z.string()).optional(),
  isActive: z.boolean().optional()
});

function validatePermissionCodes(codes) {
  const invalid = codes.filter((c) => !ALL_PERMISSION_CODES.has(c));
  if (invalid.length > 0) {
    throw badRequest(`Invalid permission codes: ${invalid.join(', ')}`, null, 'INVALID_PERMISSIONS');
  }
}

router.use(requireActiveTenant, authenticateTenant);

router.get(
  '/permissions',
  authorize('roles_users:view'),
  asyncHandler(async (_req, res) => {
    const permissions = await Permission.find().sort({ module: 1, action: 1 }).lean();
    return sendSuccess(res, { data: permissions });
  })
);

router.get(
  '/roles',
  authorize('roles_users:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Role, req.tenant._id);
    const roles = await repo.find({}, { sort: { isSystem: -1, name: 1 }, limit: 100 });
    return sendSuccess(res, { data: roles });
  })
);

router.post(
  '/roles/seed-defaults',
  authorize('roles_users:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultRoles(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Restored ${result.createdCount} default school role(s)`,
      data: result.items
    });
  })
);

router.post(
  '/roles',
  authorize('roles_users:create'),
  validate({ body: createRoleSchema }),
  asyncHandler(async (req, res) => {
    validatePermissionCodes(req.body.permissions);
    const slug = (req.body.slug || req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')).toLowerCase();
    const repo = new TenantRepository(Role, req.tenant._id);

    const existing = await repo.findOne({ slug });
    if (existing) {
      throw conflict(`Role slug "${slug}" already exists in this school`);
    }

    const role = await repo.create({
      name: req.body.name.trim(),
      slug,
      description: req.body.description,
      permissions: Array.from(new Set(req.body.permissions)),
      isSystem: false
    });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'roles_users',
      action: 'role_created',
      entityType: 'Role',
      entityId: role._id,
      after: { name: role.name, slug: role.slug },
      req
    });

    return sendSuccess(res, { statusCode: 201, message: 'Role created', data: role });
  })
);

router.patch(
  '/roles/:id',
  authorize('roles_users:update'),
  validate({ body: updateRoleSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Role, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Role not found');

    if (req.body.permissions) {
      validatePermissionCodes(req.body.permissions);
    }

    const updated = await repo.updateOneById(existing._id, {
      $set: {
        ...req.body,
        ...(req.body.permissions ? { permissions: Array.from(new Set(req.body.permissions)) } : {})
      }
    });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'roles_users',
      action: 'role_updated',
      entityType: 'Role',
      entityId: existing._id,
      after: req.body,
      req
    });

    return sendSuccess(res, { message: 'Role updated', data: updated });
  })
);

router.delete(
  '/roles/:id',
  authorize('roles_users:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Role, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Role not found');
    if (existing.isSystem) {
      throw badRequest('System default roles cannot be deleted');
    }

    const userRoleRepo = new TenantRepository(UserRole, req.tenant._id);
    const assignedCount = await userRoleRepo.countDocuments({ roleId: existing._id });
    if (assignedCount > 0) {
      throw conflict('Cannot delete a role currently assigned to users');
    }

    await repo.deleteOneById(existing._id);
    return sendSuccess(res, { message: 'Role deleted' });
  })
);

export default router;
