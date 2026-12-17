import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireModule } from '../../middleware/requireModule.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { BiometricDevice } from './biometricDevice.model.js';
import { BiometricEvent } from './biometricEvent.model.js';
import { AttendanceSyncJob } from './attendanceSyncJob.model.js';
import { testDeviceConnection } from '../../../../biometric-service/index.js';
import { ingestDeviceEvents, triggerManualDeviceSync } from './biometric.service.js';
import { generateOpaqueToken, sha256 } from '../../utils/crypto.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { notFound, unauthorized } from '../../utils/AppError.js';

const router = Router();

const createDeviceSchema = z.object({
  name: z.string().min(2).max(80),
  manufacturer: z.enum(['zkteco', 'realtime', 'essl', 'generic_push']),
  model: z.string().max(60).optional().default(''),
  serialNumber: z.string().min(2).max(60),
  ipAddress: z.string().max(60).optional().default(''),
  port: z.coerce.number().int().min(1).max(65535).optional().default(4370),
  connectionMode: z.enum(['tcp', 'rest', 'push', 'local_agent']).optional().default('local_agent'),
  timezone: z.string().max(60).optional().default('Asia/Kolkata')
});

const updateDeviceSchema = createDeviceSchema.partial().extend({
  isActive: z.boolean().optional()
});

const ingestEventsSchema = z.object({
  events: z
    .array(
      z.object({
        biometricCode: z.string().min(1),
        punchTime: z.union([z.string(), z.date()]),
        punchType: z.enum(['in', 'out', 'unknown']).optional().default('unknown')
      })
    )
    .min(1)
    .max(1000)
});

router.use(requireActiveTenant, requireModule('biometrics'));

// Authenticated device/local-agent ingestion endpoint (uses X-Device-Id + X-Device-Secret)
router.post(
  '/events/ingest',
  validate({ body: ingestEventsSchema }),
  asyncHandler(async (req, res) => {
    const deviceId = req.headers['x-device-id'];
    const deviceSecret = req.headers['x-device-secret'];

    if (!deviceId || !deviceSecret) {
      throw unauthorized('Device credentials (X-Device-Id, X-Device-Secret) required', 'DEVICE_AUTH_REQUIRED');
    }

    const deviceRepo = new TenantRepository(BiometricDevice, req.tenant._id);
    const device = await deviceRepo.findById(deviceId);
    if (!device || !device.isActive) {
      throw unauthorized('Biometric device not found or inactive', 'INVALID_DEVICE');
    }

    if (sha256(deviceSecret) !== device.apiSecretHash) {
      throw unauthorized('Invalid biometric device secret', 'INVALID_DEVICE_SECRET');
    }

    const job = await ingestDeviceEvents({
      tenantId: req.tenant._id,
      device,
      rawEvents: req.body.events,
      triggerType: device.connectionMode === 'push' ? 'scheduled' : 'local_agent'
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Biometric events processed',
      data: job
    });
  })
);

// School Admin / Biometric Operator routes
router.use(authenticateTenant);

router.get(
  '/devices',
  authorize('biometrics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(BiometricDevice, req.tenant._id);
    const devices = await repo.find({}, { projection: '-apiSecretHash', sort: { createdAt: -1 }, limit: 100 });
    return sendSuccess(res, { data: devices });
  })
);

router.post(
  '/devices',
  authorize('biometrics:create'),
  validate({ body: createDeviceSchema }),
  asyncHandler(async (req, res) => {
    const plainSecret = `bio_${generateOpaqueToken(20)}`;
    const repo = new TenantRepository(BiometricDevice, req.tenant._id);
    const device = await repo.create({
      ...req.body,
      apiSecretHash: sha256(plainSecret)
    });

    const sanitized = device.toObject();
    delete sanitized.apiSecretHash;

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Biometric device registered. Save the API secret securely.',
      data: { device: sanitized, apiSecret: plainSecret }
    });
  })
);

router.patch(
  '/devices/:id',
  authorize('biometrics:update'),
  validate({ body: updateDeviceSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(BiometricDevice, req.tenant._id);
    const updated = await repo.updateOneById(req.params.id, { $set: req.body });
    if (!updated) throw notFound('Biometric device not found');
    const obj = updated.toObject();
    delete obj.apiSecretHash;
    return sendSuccess(res, { message: 'Biometric device updated', data: obj });
  })
);

router.post(
  '/devices/:id/test-connection',
  authorize('biometrics:manage'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(BiometricDevice, req.tenant._id);
    const device = await repo.findById(req.params.id);
    if (!device) throw notFound('Biometric device not found');

    try {
      const result = await testDeviceConnection(device.toObject());
      await repo.updateOneById(device._id, {
        $set: { connectionStatus: 'online', lastError: '' }
      });
      return sendSuccess(res, { message: 'Adapter connection check succeeded', data: result });
    } catch (err) {
      await repo.updateOneById(device._id, {
        $set: { connectionStatus: 'error', lastError: err.message }
      });
      return sendSuccess(res, {
        message: 'Adapter connection check failed',
        data: { connected: false, error: err.message }
      });
    }
  })
);

router.post(
  '/devices/:id/sync',
  authorize('biometrics:manage'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(BiometricDevice, req.tenant._id);
    const device = await repo.findById(req.params.id);
    if (!device) throw notFound('Biometric device not found');

    const job = await triggerManualDeviceSync({ tenantId: req.tenant._id, device });
    return sendSuccess(res, { message: 'Biometric sync completed', data: job });
  })
);

router.get(
  '/events',
  authorize('biometrics:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const repo = new TenantRepository(BiometricEvent, req.tenant._id);
    const filter = {};
    if (req.query.deviceId) filter.deviceId = req.query.deviceId;
    if (req.query.processedStatus) filter.processedStatus = req.query.processedStatus;
    const result = await repo.paginate(filter, {
      page,
      limit,
      sort: { punchTime: -1 },
      populate: [
        { path: 'deviceId', select: 'name manufacturer serialNumber' },
        { path: 'employeeId', select: 'employeeCode firstName lastName' }
      ]
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.get(
  '/sync-jobs',
  authorize('biometrics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(AttendanceSyncJob, req.tenant._id);
    const filter = req.query.deviceId ? { deviceId: req.query.deviceId } : {};
    const jobs = await repo.find(filter, {
      sort: { startedAt: -1 },
      limit: 100,
      populate: { path: 'deviceId', select: 'name serialNumber' }
    });
    return sendSuccess(res, { data: jobs });
  })
);

export default router;
