import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireModule } from '../../middleware/requireModule.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Vehicle } from './vehicle.model.js';
import { Driver } from './driver.model.js';
import { TransportRoute } from './transportRoute.model.js';
import { TransportStop } from './transportStop.model.js';
import { StudentTransportAssignment } from './studentTransportAssignment.model.js';
import { Student } from '../students/student.model.js';
import { AcademicSession } from '../academics/academicSession.model.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { badRequest, conflict, notFound } from '../../utils/AppError.js';

const router = Router();

const vehicleSchema = z.object({
  registrationNumber: z.string().min(3).max(30),
  vehicleType: z.enum(['bus', 'van', 'auto']).default('bus'),
  model: z.string().max(60).optional().default(''),
  seatingCapacity: z.coerce.number().int().min(1).max(100),
  insuranceExpiry: z.coerce.date().nullable().optional(),
  permitExpiry: z.coerce.date().nullable().optional(),
  fitnessExpiry: z.coerce.date().nullable().optional(),
  status: z.enum(['active', 'maintenance', 'retired']).optional().default('active')
});

const driverSchema = z.object({
  employeeId: z.string().min(12).nullable().optional(),
  name: z.string().min(2).max(80),
  phone: z.string().min(5).max(25),
  licenseNumber: z.string().min(3).max(40),
  licenseExpiry: z.coerce.date().nullable().optional(),
  address: z.string().max(250).optional().default('')
});

const routeSchema = z.object({
  routeCode: z.string().min(2).max(20),
  name: z.string().min(2).max(100),
  vehicleId: z.string().min(12).nullable().optional(),
  driverId: z.string().min(12).nullable().optional(),
  helperName: z.string().max(80).optional().default('')
});

const stopSchema = z.object({
  routeId: z.string().min(12),
  stopName: z.string().min(2).max(100),
  stopOrder: z.coerce.number().int().min(1),
  pickupTime: z.string().max(20).optional().default(''),
  dropTime: z.string().max(20).optional().default(''),
  monthlyFee: z.coerce.number().min(0).optional().default(0),
  landmark: z.string().max(120).optional().default('')
});

const assignmentSchema = z.object({
  academicSessionId: z.string().min(12),
  studentId: z.string().min(12),
  routeId: z.string().min(12),
  stopId: z.string().min(12),
  effectiveFrom: z.coerce.date().optional()
});

router.use(requireActiveTenant, authenticateTenant);
router.use('/transport', requireModule('transport'));

router.get(
  '/transport/vehicles',
  authorize('transport:view'),
  asyncHandler(async (req, res) => {
    const vehicles = await new TenantRepository(Vehicle, req.tenant._id).find({}, { sort: { registrationNumber: 1 }, limit: 100 });
    return sendSuccess(res, { data: vehicles });
  })
);

router.post(
  '/transport/vehicles',
  authorize('transport:create'),
  validate({ body: vehicleSchema }),
  asyncHandler(async (req, res) => {
    const vehicle = await new TenantRepository(Vehicle, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Vehicle registered', data: vehicle });
  })
);

router.patch(
  '/transport/vehicles/:id',
  authorize('transport:update'),
  validate({ body: vehicleSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(Vehicle, req.tenant._id).updateOneById(
      req.params.id,
      { $set: req.body }
    );
    if (!updated) throw notFound('Vehicle not found');
    return sendSuccess(res, { message: 'Vehicle updated', data: updated });
  })
);

router.get(
  '/transport/drivers',
  authorize('transport:view'),
  asyncHandler(async (req, res) => {
    const drivers = await new TenantRepository(Driver, req.tenant._id).find({}, { sort: { name: 1 }, limit: 100 });
    return sendSuccess(res, { data: drivers });
  })
);

router.post(
  '/transport/drivers',
  authorize('transport:create'),
  validate({ body: driverSchema }),
  asyncHandler(async (req, res) => {
    const driver = await new TenantRepository(Driver, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Driver registered', data: driver });
  })
);

router.patch(
  '/transport/drivers/:id',
  authorize('transport:update'),
  validate({ body: driverSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(Driver, req.tenant._id).updateOneById(
      req.params.id,
      { $set: req.body }
    );
    if (!updated) throw notFound('Driver not found');
    return sendSuccess(res, { message: 'Driver updated', data: updated });
  })
);

router.get(
  '/transport/routes',
  authorize('transport:view'),
  asyncHandler(async (req, res) => {
    const routes = await new TenantRepository(TransportRoute, req.tenant._id).find(
      {},
      {
        sort: { routeCode: 1 },
        limit: 100,
        populate: [
          { path: 'vehicleId', select: 'registrationNumber vehicleType seatingCapacity status' },
          { path: 'driverId', select: 'name phone licenseNumber' }
        ]
      }
    );
    return sendSuccess(res, { data: routes });
  })
);

router.post(
  '/transport/routes',
  authorize('transport:create'),
  validate({ body: routeSchema }),
  asyncHandler(async (req, res) => {
    const route = await new TenantRepository(TransportRoute, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Route created', data: route });
  })
);

router.patch(
  '/transport/routes/:id',
  authorize('transport:update'),
  validate({ body: routeSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(TransportRoute, req.tenant._id).updateOneById(
      req.params.id,
      { $set: req.body }
    );
    if (!updated) throw notFound('Route not found');
    return sendSuccess(res, { message: 'Route updated', data: updated });
  })
);

router.get(
  '/transport/stops',
  authorize('transport:view'),
  asyncHandler(async (req, res) => {
    const filter = req.query.routeId ? { routeId: req.query.routeId } : {};
    const stops = await new TenantRepository(TransportStop, req.tenant._id).find(filter, {
      sort: { stopOrder: 1 },
      limit: 300,
      populate: { path: 'routeId', select: 'routeCode name' }
    });
    return sendSuccess(res, { data: stops });
  })
);

router.post(
  '/transport/stops',
  authorize('transport:create'),
  validate({ body: stopSchema }),
  asyncHandler(async (req, res) => {
    const route = await new TenantRepository(TransportRoute, req.tenant._id).findById(req.body.routeId);
    if (!route) throw notFound('Transport route not found');
    const stop = await new TenantRepository(TransportStop, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Stop added', data: stop });
  })
);

router.patch(
  '/transport/stops/:id',
  authorize('transport:update'),
  validate({ body: stopSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(TransportStop, req.tenant._id).updateOneById(
      req.params.id,
      { $set: req.body }
    );
    if (!updated) throw notFound('Stop not found');
    return sendSuccess(res, { message: 'Stop updated', data: updated });
  })
);

router.get(
  '/transport/assignments',
  authorize('transport:view'),
  asyncHandler(async (req, res) => {
    const filter = { status: 'active' };
    if (req.query.routeId) filter.routeId = req.query.routeId;
    if (req.query.studentId) filter.studentId = req.query.studentId;
    const assignments = await new TenantRepository(StudentTransportAssignment, req.tenant._id).find(
      filter,
      {
        limit: 500,
        populate: [
          { path: 'studentId', select: 'admissionNumber firstName lastName currentClassId' },
          { path: 'routeId', select: 'routeCode name' },
          { path: 'stopId', select: 'stopName pickupTime dropTime monthlyFee' }
        ]
      }
    );
    return sendSuccess(res, { data: assignments });
  })
);

router.post(
  '/transport/assignments',
  authorize('transport:create'),
  validate({ body: assignmentSchema }),
  asyncHandler(async (req, res) => {
    const [sessionDoc, student, route, stop] = await Promise.all([
      new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.academicSessionId),
      new TenantRepository(Student, req.tenant._id).findOne({ _id: req.body.studentId, isDeleted: false }),
      new TenantRepository(TransportRoute, req.tenant._id).findById(req.body.routeId, {
        populate: { path: 'vehicleId', select: 'seatingCapacity' }
      }),
      new TenantRepository(TransportStop, req.tenant._id).findById(req.body.stopId)
    ]);

    if (!sessionDoc || !student || !route || !stop) {
      throw notFound('Session, student, route, or stop not found');
    }
    if (String(stop.routeId) !== String(route._id)) {
      throw badRequest('Selected stop does not belong to the selected route');
    }

    const assignRepo = new TenantRepository(StudentTransportAssignment, req.tenant._id);
    const existing = await assignRepo.findOne({
      academicSessionId: sessionDoc._id,
      studentId: student._id,
      status: 'active'
    });
    if (existing) {
      throw conflict('Student already has an active transport assignment in this session');
    }

    if (route.vehicleId?.seatingCapacity) {
      const currentAssigned = await assignRepo.countDocuments({
        academicSessionId: sessionDoc._id,
        routeId: route._id,
        status: 'active'
      });
      if (currentAssigned >= route.vehicleId.seatingCapacity) {
        throw badRequest(
          `Vehicle seating capacity (${route.vehicleId.seatingCapacity}) reached for this route`,
          null,
          'VEHICLE_CAPACITY_EXCEEDED'
        );
      }
    }

    const assignment = await assignRepo.create({
      academicSessionId: sessionDoc._id,
      studentId: student._id,
      routeId: route._id,
      stopId: stop._id,
      effectiveFrom: req.body.effectiveFrom || new Date(),
      status: 'active'
    });

    return sendSuccess(res, { statusCode: 201, message: 'Student assigned to route', data: assignment });
  })
);

router.delete(
  '/transport/assignments/:id',
  authorize('transport:delete'),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(StudentTransportAssignment, req.tenant._id).updateOneById(
      req.params.id,
      { $set: { status: 'inactive', effectiveTo: new Date() } }
    );
    if (!updated) throw notFound('Transport assignment not found');
    return sendSuccess(res, { message: 'Transport assignment deactivated' });
  })
);

export default router;
