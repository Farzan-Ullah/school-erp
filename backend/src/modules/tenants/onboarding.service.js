import { withTransaction } from '../../database/withTransaction.js';
import { RESERVED_SUBDOMAINS, Tenant } from './tenant.model.js';
import { SchoolSettings } from './schoolSettings.model.js';
import { SubscriptionPlan } from '../subscriptions/subscriptionPlan.model.js';
import { Subscription } from '../subscriptions/subscription.model.js';
import { Role } from '../roles/role.model.js';
import { DEFAULT_SCHOOL_ROLES } from '../roles/permissionCatalog.js';
import { User } from '../users/user.model.js';
import { SchoolMembership } from '../users/schoolMembership.model.js';
import { UserRole } from '../roles/userRole.model.js';
import { badRequest, conflict, notFound } from '../../utils/AppError.js';
import { hashPassword } from '../../utils/crypto.js';
import { recordPlatformAudit, recordTenantAudit } from '../../services/audit.service.js';

export function normalizeSubdomain(raw = '') {
  return String(raw).trim().toLowerCase();
}

export function validateSubdomainAvailable(subdomain) {
  if (!/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$/.test(subdomain)) {
    throw badRequest(
      'Subdomain must be 3–32 characters using lowercase letters, numbers, and hyphens',
      null,
      'INVALID_SUBDOMAIN'
    );
  }
  if (RESERVED_SUBDOMAINS.has(subdomain)) {
    throw conflict(`Subdomain "${subdomain}" is reserved`, 'RESERVED_SUBDOMAIN');
  }
}

export async function provisionSchoolTenant({
  schoolName,
  subdomain,
  schoolEmail,
  phone = '',
  address = '',
  planCode = 'standard',
  billingCycle = 'monthly',
  adminFirstName,
  adminLastName = '',
  adminEmail,
  adminPassword,
  actorPlatformUserId = null,
  req = null
}) {
  const cleanSubdomain = normalizeSubdomain(subdomain);
  validateSubdomainAvailable(cleanSubdomain);

  const existingTenant = await Tenant.findOne({ subdomain: cleanSubdomain }).lean();
  if (existingTenant) {
    throw conflict(`Subdomain "${cleanSubdomain}" is already taken`, 'SUBDOMAIN_TAKEN');
  }

  const plan = await SubscriptionPlan.findOne({ code: planCode.toLowerCase(), isActive: true }).lean();
  if (!plan) {
    throw notFound(`Subscription plan "${planCode}" not found`, 'PLAN_NOT_FOUND');
  }

  return withTransaction(async (session) => {
    const now = new Date();
    const trialDays = plan.trialDays || 14;
    const trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
    const cycleDays = billingCycle === 'annual' ? 365 : 30;
    const endDate = trialDays > 0 ? trialEndsAt : new Date(now.getTime() + cycleDays * 24 * 60 * 60 * 1000);

    const [tenant] = await Tenant.create(
      [
        {
          name: schoolName.trim(),
          subdomain: cleanSubdomain,
          status: trialDays > 0 ? 'trial' : 'active',
          email: schoolEmail.trim().toLowerCase(),
          phone,
          address,
          limitsSnapshot: {
            maxStudents: plan.maxStudents,
            maxStaff: plan.maxStaff,
            maxStorageBytes: plan.storageAllowanceBytes
          }
        }
      ],
      session ? { session } : undefined
    );

    const [subscription] = await Subscription.create(
      [
        {
          tenantId: tenant._id,
          planId: plan._id,
          billingCycle,
          status: trialDays > 0 ? 'trialing' : 'active',
          startDate: now,
          endDate,
          trialEndsAt: trialDays > 0 ? trialEndsAt : null,
          amount: billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice,
          currency: plan.currency
        }
      ],
      session ? { session } : undefined
    );

    tenant.currentSubscriptionId = subscription._id;
    await tenant.save(session ? { session } : undefined);

    await SchoolSettings.create(
      [
        {
          tenantId: tenant._id,
          schoolName: tenant.name,
          email: tenant.email,
          phone: tenant.phone,
          address: tenant.address
        }
      ],
      session ? { session } : undefined
    );

    const createdRoles = await Role.create(
      DEFAULT_SCHOOL_ROLES.map((r) => ({ ...r, tenantId: tenant._id })),
      session ? { session } : undefined
    );

    const adminRole = createdRoles.find((r) => r.slug === 'school_admin');

    const normalizedAdminEmail = adminEmail.trim().toLowerCase();
    let adminUser = await User.findOne({ email: normalizedAdminEmail }).session(session || null);
    if (!adminUser) {
      const passwordHash = await hashPassword(adminPassword);
      const [createdUser] = await User.create(
        [
          {
            firstName: adminFirstName.trim(),
            lastName: adminLastName.trim(),
            email: normalizedAdminEmail,
            phone,
            passwordHash,
            isActive: true
          }
        ],
        session ? { session } : undefined
      );
      adminUser = createdUser;
    }

    await SchoolMembership.create(
      [
        {
          tenantId: tenant._id,
          userId: adminUser._id,
          status: 'active',
          isDefault: true
        }
      ],
      session ? { session } : undefined
    );

    await UserRole.create(
      [
        {
          tenantId: tenant._id,
          userId: adminUser._id,
          roleId: adminRole._id
        }
      ],
      session ? { session } : undefined
    );

    await recordTenantAudit({
      tenantId: tenant._id,
      actorUserId: adminUser._id,
      module: 'tenants',
      action: 'school_onboarded',
      entityType: 'Tenant',
      entityId: tenant._id,
      after: { subdomain: tenant.subdomain, planCode: plan.code },
      req,
      session
    });

    await recordPlatformAudit({
      actorId: actorPlatformUserId,
      action: 'tenant_created',
      targetType: 'Tenant',
      targetId: tenant._id,
      tenantId: tenant._id,
      metadata: { subdomain: tenant.subdomain, planCode: plan.code, selfService: !actorPlatformUserId },
      req,
      session
    });

    return {
      tenant,
      subscription,
      plan,
      adminUser: {
        id: adminUser._id,
        firstName: adminUser.firstName,
        lastName: adminUser.lastName,
        email: adminUser.email
      }
    };
  });
}
