import { AuditLog } from '../modules/tenants/auditLog.model.js';
import { PlatformAuditLog } from '../modules/platform/platformAuditLog.model.js';

export async function recordTenantAudit({
  tenantId,
  actorUserId = null,
  module,
  action,
  entityType,
  entityId = null,
  before = null,
  after = null,
  req = null,
  session = null
}) {
  const payload = {
    tenantId,
    actorUserId,
    module,
    action,
    entityType,
    entityId: entityId ? String(entityId) : null,
    before,
    after,
    ipAddress: req?.ip || '',
    userAgent: req?.headers?.['user-agent'] || ''
  };
  await AuditLog.create([payload], session ? { session } : undefined);
}

export async function recordPlatformAudit({
  actorId = null,
  action,
  targetType,
  targetId = null,
  tenantId = null,
  metadata = {},
  req = null,
  session = null
}) {
  const payload = {
    actorId,
    action,
    targetType,
    targetId: targetId ? String(targetId) : null,
    tenantId,
    metadata,
    ipAddress: req?.ip || '',
    userAgent: req?.headers?.['user-agent'] || ''
  };
  await PlatformAuditLog.create([payload], session ? { session } : undefined);
}
