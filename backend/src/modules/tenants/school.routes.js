import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { SchoolSettings } from './schoolSettings.model.js';
import { AuditLog } from './auditLog.model.js';
import { Tenant } from './tenant.model.js';
import { Subscription } from '../subscriptions/subscription.model.js';
import { SubscriptionPlan } from '../subscriptions/subscriptionPlan.model.js';
import { PlatformPayment } from '../subscriptions/platformPayment.model.js';
import { File } from '../files/file.model.js';
import { SchoolMembership } from '../users/schoolMembership.model.js';
import { Role } from '../roles/role.model.js';
import { Student } from '../students/student.model.js';
import { Employee } from '../employees/employee.model.js';
import { EmployeeSalaryRecord } from '../employees/employeeSalaryRecord.model.js';
import { SchoolClass } from '../academics/class.model.js';
import { Section } from '../academics/section.model.js';
import { StudentAttendance } from '../attendance/studentAttendance.model.js';
import { StaffAttendance } from '../attendance/staffAttendance.model.js';
import { FeePayment } from '../fees/feePayment.model.js';
import { FeeInstallment } from '../fees/feeInstallment.model.js';
import { Expense } from '../accounts/expense.model.js';
import { IncomeEntry } from '../accounts/incomeEntry.model.js';
import { getAccountsFinancialOverview } from '../accounts/accounts.service.js';
import { InventoryItem } from '../inventory/inventoryItem.model.js';
import { Vehicle } from '../transport/vehicle.model.js';
import { TransportRoute } from '../transport/transportRoute.model.js';
import { StudentTransportAssignment } from '../transport/studentTransportAssignment.model.js';
import { AdmissionEnquiry } from '../admissions/admissionEnquiry.model.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { seedAllSchoolDefaults } from '../../services/schoolSeed.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';

const router = Router();

const updateProfileSchema = z.object({
  schoolName: z.string().min(2).max(120).optional(),
  affiliationNumber: z.string().max(60).optional(),
  board: z.string().max(60).optional(),
  phone: z.string().max(25).optional(),
  email: z.string().email().optional(),
  website: z.string().max(150).optional(),
  address: z.string().max(300).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  pinCode: z.string().max(20).optional()
});

const updateSettingsSchema = z.object({
  timezone: z.string().max(60).optional(),
  currency: z.string().min(3).max(5).optional(),
  dateFormat: z.string().max(20).optional(),
  notificationPreferences: z
    .object({
      inAppEnabled: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
      smsEnabled: z.boolean().optional(),
      whatsappEnabled: z.boolean().optional()
    })
    .optional(),
  attendanceSettings: z
    .object({
      autoAbsentAlert: z.boolean().optional(),
      workingHoursThresholdMinutes: z.number().int().min(60).max(1440).optional()
    })
    .optional()
});

const updateBrandingSchema = z.object({
  logoUrl: z.string().max(500).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  tagline: z.string().max(160).optional()
});

router.use(requireActiveTenant);

// Public-safe school branding endpoint for branded login page on <school>.yourschoolerp.com
router.get(
  '/school/branding',
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolSettings, req.tenant._id);
    const settings = await repo.findOne({});
    return sendSuccess(res, {
      data: {
        name: req.tenant.name,
        subdomain: req.tenant.subdomain,
        logoUrl: settings?.logoUrl || req.tenant.logoUrl || '',
        branding: settings?.branding || req.tenant.branding
      }
    });
  })
);

router.use(authenticateTenant);

router.get(
  '/school/profile',
  authorize('school_settings:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolSettings, req.tenant._id);
    const settings = await repo.findOne({});
    return sendSuccess(res, { data: { tenant: req.tenant, settings } });
  })
);

router.get(
  '/school/subscription',
  authorize('school_settings:view'),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant._id;
    const studentRepo = new TenantRepository(Student, tenantId);
    const employeeRepo = new TenantRepository(Employee, tenantId);
    const memberRepo = new TenantRepository(SchoolMembership, tenantId);
    const fileRepo = new TenantRepository(File, tenantId);

    const [
      currentSubDoc,
      subscriptionHistory,
      payments,
      studentsCount,
      staffCount,
      activeUsersCount,
      storageAgg
    ] = await Promise.all([
      req.tenant.currentSubscriptionId
        ? Subscription.findOne({ _id: req.tenant.currentSubscriptionId, tenantId }).populate('planId').lean()
        : Promise.resolve(null),
      Subscription.find({ tenantId })
        .populate('planId', 'name code monthlyPrice annualPrice currency enabledModules featureFlags maxStudents maxStaff storageAllowanceBytes trialDays')
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
      PlatformPayment.find({ tenantId }).sort({ paidAt: -1, createdAt: -1 }).limit(20).lean(),
      studentRepo.countDocuments({ isDeleted: false }),
      employeeRepo.countDocuments({ isDeleted: false }),
      memberRepo.countDocuments({ status: 'active' }),
      fileRepo.aggregate([{ $group: { _id: null, total: { $sum: '$sizeBytes' } } }])
    ]);

    const currentSubscription = currentSubDoc || subscriptionHistory[0] || null;
    let plan = currentSubscription?.planId && typeof currentSubscription.planId === 'object'
      ? currentSubscription.planId
      : null;

    if (!plan) {
      plan = await SubscriptionPlan.findOne({ code: 'standard', isActive: true }).lean();
    }

    const storageBytes = storageAgg?.[0]?.total || 0;
    const limits = {
      maxStudents: req.tenant.limitsSnapshot?.maxStudents || plan?.maxStudents || 0,
      maxStaff: req.tenant.limitsSnapshot?.maxStaff || plan?.maxStaff || 0,
      maxStorageBytes: req.tenant.limitsSnapshot?.maxStorageBytes || plan?.storageAllowanceBytes || 0
    };

    const endDate = currentSubscription?.endDate ? new Date(currentSubscription.endDate) : null;
    const daysRemaining = endDate ? Math.ceil((endDate.getTime() - Date.now()) / 86400000) : null;

    return sendSuccess(res, {
      data: {
        school: {
          name: req.tenant.name,
          subdomain: req.tenant.subdomain,
          status: req.tenant.status,
          suspensionReason: req.tenant.suspensionReason || ''
        },
        subscription: currentSubscription
          ? {
              ...currentSubscription,
              daysRemaining,
              isExpiringSoon: daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 7,
              isExpired: daysRemaining !== null && daysRemaining < 0
            }
          : null,
        plan,
        limits,
        usage: {
          students: studentsCount,
          staff: staffCount,
          activeUsers: activeUsersCount,
          storageBytes
        },
        subscriptionHistory,
        payments
      }
    });
  })
);

router.patch(
  '/school/profile',
  authorize('school_settings:update'),
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolSettings, req.tenant._id);
    const existing = await repo.findOne({});
    const updated = await repo.updateOneById(existing._id, { $set: req.body });

    if (req.body.schoolName || req.body.email || req.body.phone || req.body.address) {
      await Tenant.findByIdAndUpdate(req.tenant._id, {
        $set: {
          ...(req.body.schoolName ? { name: req.body.schoolName } : {}),
          ...(req.body.email ? { email: req.body.email } : {}),
          ...(req.body.phone !== undefined ? { phone: req.body.phone } : {}),
          ...(req.body.address !== undefined ? { address: req.body.address } : {})
        }
      });
    }

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'school_settings',
      action: 'profile_updated',
      entityType: 'SchoolSettings',
      entityId: existing._id,
      after: req.body,
      req
    });

    return sendSuccess(res, { message: 'School profile updated', data: updated });
  })
);

router.get(
  '/school/settings',
  authorize('school_settings:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolSettings, req.tenant._id);
    const settings = await repo.findOne({});
    return sendSuccess(res, { data: settings });
  })
);

router.patch(
  '/school/settings',
  authorize('school_settings:manage'),
  validate({ body: updateSettingsSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolSettings, req.tenant._id);
    const existing = await repo.findOne({});
    const updated = await repo.updateOneById(existing._id, { $set: req.body });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'school_settings',
      action: 'settings_updated',
      entityType: 'SchoolSettings',
      entityId: existing._id,
      after: req.body,
      req
    });

    return sendSuccess(res, { message: 'School settings updated', data: updated });
  })
);

router.patch(
  '/school/branding',
  authorize('school_settings:manage'),
  validate({ body: updateBrandingSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolSettings, req.tenant._id);
    const existing = await repo.findOne({});
    const updatePayload = {
      ...(req.body.logoUrl !== undefined ? { logoUrl: req.body.logoUrl } : {}),
      ...(req.body.primaryColor || req.body.accentColor || req.body.tagline !== undefined
        ? {
            branding: {
              primaryColor: req.body.primaryColor || existing?.branding?.primaryColor || '#0f172a',
              accentColor: req.body.accentColor || existing?.branding?.accentColor || '#2563eb',
              tagline: req.body.tagline !== undefined ? req.body.tagline : existing?.branding?.tagline || ''
            }
          }
        : {})
    };

    const updated = await repo.updateOneById(existing._id, { $set: updatePayload });
    await Tenant.findByIdAndUpdate(req.tenant._id, {
      $set: {
        ...(req.body.logoUrl !== undefined ? { logoUrl: req.body.logoUrl } : {}),
        ...(updatePayload.branding
          ? {
              branding: {
                primaryColor: updatePayload.branding.primaryColor,
                accentColor: updatePayload.branding.accentColor
              }
            }
          : {})
      }
    });

    return sendSuccess(res, { message: 'School branding updated', data: updated });
  })
);

router.post(
  '/school/seed-defaults',
  authorize('school_settings:manage'),
  asyncHandler(async (req, res) => {
    const summary = await seedAllSchoolDefaults(req.tenant);
    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'school_settings',
      action: 'school_defaults_seeded',
      entityType: 'Tenant',
      entityId: req.tenant._id,
      after: summary,
      req
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'All school default master records seeded successfully',
      data: summary
    });
  })
);

router.get(
  '/audit-logs',
  authorize('audit_logs:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const repo = new TenantRepository(AuditLog, req.tenant._id);
    const filter = {};
    if (req.query.module) filter.module = req.query.module;
    const result = await repo.paginate(filter, {
      page,
      limit,
      populate: { path: 'actorUserId', select: 'firstName lastName email' }
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.get(
  '/dashboard/overview',
  authorize('dashboard:view'),
  asyncHandler(async (req, res) => {
    const memberRepo = new TenantRepository(SchoolMembership, req.tenant._id);
    const roleRepo = new TenantRepository(Role, req.tenant._id);
    const auditRepo = new TenantRepository(AuditLog, req.tenant._id);
    const studentRepo = new TenantRepository(Student, req.tenant._id);
    const employeeRepo = new TenantRepository(Employee, req.tenant._id);
    const salaryRepo = new TenantRepository(EmployeeSalaryRecord, req.tenant._id);
    const classRepo = new TenantRepository(SchoolClass, req.tenant._id);
    const sectionRepo = new TenantRepository(Section, req.tenant._id);
    const stuAttRepo = new TenantRepository(StudentAttendance, req.tenant._id);
    const staffAttRepo = new TenantRepository(StaffAttendance, req.tenant._id);
    const feePayRepo = new TenantRepository(FeePayment, req.tenant._id);
    const feeInstRepo = new TenantRepository(FeeInstallment, req.tenant._id);
    const expenseRepo = new TenantRepository(Expense, req.tenant._id);
    const incomeRepo = new TenantRepository(IncomeEntry, req.tenant._id);
    const invItemRepo = new TenantRepository(InventoryItem, req.tenant._id);
    const vehicleRepo = new TenantRepository(Vehicle, req.tenant._id);
    const routeRepo = new TenantRepository(TransportRoute, req.tenant._id);
    const transportAssignRepo = new TenantRepository(StudentTransportAssignment, req.tenant._id);
    const admissionRepo = new TenantRepository(AdmissionEnquiry, req.tenant._id);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const currentMonth = todayStr.slice(0, 7);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const tomorrowDate = new Date(todayDate.getTime() + 86400000);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const toObjectId = (val) =>
      val && mongoose.Types.ObjectId.isValid(val) ? new mongoose.Types.ObjectId(val) : null;

    const studentFilter = { isDeleted: false, status: 'active' };
    const studentAggMatch = { isDeleted: false, status: 'active' };
    if (req.query.sessionId) {
      studentFilter.currentSessionId = req.query.sessionId;
      const oid = toObjectId(req.query.sessionId);
      if (oid) studentAggMatch.currentSessionId = oid;
    }
    if (req.query.classId) {
      studentFilter.currentClassId = req.query.classId;
      const oid = toObjectId(req.query.classId);
      if (oid) studentAggMatch.currentClassId = oid;
    }
    if (req.query.sectionId) {
      studentFilter.currentSectionId = req.query.sectionId;
      const oid = toObjectId(req.query.sectionId);
      if (oid) studentAggMatch.currentSectionId = oid;
    }

    const sectionFilter = { isActive: true };
    if (req.query.classId) sectionFilter.classId = req.query.classId;

    const [
      activeUsers,
      totalRoles,
      totalStudents,
      totalEmployees,
      totalTeachers,
      totalClasses,
      totalSections,
      todayStudentPresent,
      todayStudentMarked,
      todayStaffPresent,
      todayStaffMarked,
      feeTodayAgg,
      feeMonthAgg,
      outstandingAgg,
      expenseMonthAgg,
      incomeMonthAgg,
      lowStockCount,
      totalVehicles,
      activeRoutes,
      transportAssignedStudents,
      pendingAdmissionsCount,
      pendingSalaryCount,
      recentActivities,
      classDist,
      genderAgg,
      attendanceTrendRaw,
      financeOverview
    ] = await Promise.all([
      memberRepo.countDocuments({ status: 'active' }),
      roleRepo.countDocuments({ isActive: true }),
      studentRepo.countDocuments(studentFilter),
      employeeRepo.countDocuments({ isDeleted: false, employmentStatus: 'active' }),
      employeeRepo.countDocuments({ isDeleted: false, employmentStatus: 'active', staffType: 'teaching' }),
      classRepo.countDocuments({ isActive: true }),
      sectionRepo.countDocuments(sectionFilter),
      stuAttRepo.countDocuments({ date: todayDate, status: { $in: ['present', 'late'] } }),
      stuAttRepo.countDocuments({ date: todayDate }),
      staffAttRepo.countDocuments({ date: todayDate, status: { $in: ['present', 'late', 'half_day'] } }),
      staffAttRepo.countDocuments({ date: todayDate }),
      feePayRepo.aggregate([
        { $match: { status: 'completed', paymentDate: { $gte: todayDate, $lt: tomorrowDate } } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      feePayRepo.aggregate([
        { $match: { status: 'completed', paymentDate: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      feeInstRepo.aggregate([
        { $match: { balanceAmount: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: '$balanceAmount' } } }
      ]),
      expenseRepo.aggregate([
        { $match: { status: 'recorded', expenseDate: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      incomeRepo.aggregate([
        { $match: { date: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      invItemRepo.countDocuments({ isActive: true, $expr: { $lte: ['$currentStock', '$minStockLevel'] } }),
      vehicleRepo.countDocuments({ status: 'active' }),
      routeRepo.countDocuments({ isActive: true }),
      transportAssignRepo.countDocuments({ status: 'active' }),
      admissionRepo.countDocuments({ status: { $in: ['new', 'contacted', 'visit_scheduled', 'verified'] } }),
      salaryRepo.countDocuments({ salaryMonth: currentMonth, status: 'pending' }),
      auditRepo.find({}, { limit: 20, populate: { path: 'actorUserId', select: 'firstName lastName email' } }),
      studentRepo.aggregate([
        { $match: studentAggMatch },
        { $group: { _id: '$currentClassId', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'schoolclasses',
            localField: '_id',
            foreignField: '_id',
            as: 'classDoc'
          }
        },
        { $unwind: { path: '$classDoc', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            classId: '$_id',
            className: { $ifNull: ['$classDoc.name', 'Unassigned'] },
            levelOrder: { $ifNull: ['$classDoc.levelOrder', 99] },
            students: '$count'
          }
        },
        { $sort: { levelOrder: 1 } }
      ]),
      studentRepo.aggregate([
        { $match: studentAggMatch },
        { $group: { _id: '$gender', count: { $sum: 1 } } }
      ]),
      stuAttRepo.aggregate([
        { $match: {} },
        {
          $group: {
            _id: '$date',
            present: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } },
            absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            total: { $sum: 1 }
          }
        },
        { $sort: { _id: -1 } },
        { $limit: 10 }
      ]),
      getAccountsFinancialOverview({ tenantId: req.tenant._id, salaryMonth: currentMonth, months: 6 })
    ]);

    const genderBreakdown = { male: 0, female: 0, other: 0 };
    for (const g of genderAgg) {
      if (g._id && genderBreakdown[g._id] !== undefined) {
        genderBreakdown[g._id] = g.count;
      }
    }

    const attendanceTrend = attendanceTrendRaw
      .slice()
      .reverse()
      .map((d) => ({
        date: new Date(d._id).toISOString().slice(5, 10),
        fullDate: new Date(d._id).toISOString().slice(0, 10),
        present: d.present,
        absent: d.absent,
        total: d.total,
        rate: d.total ? Math.round((d.present / d.total) * 100) : 0
      }));

    const currentMonthTrend = (financeOverview?.monthlyTrend || []).slice(-1)[0];
    const monthlyTotalExpense = currentMonthTrend?.totalExpense ?? (expenseMonthAgg[0]?.total || 0);
    const monthlyTotalIncome =
      currentMonthTrend?.totalIncome ??
      (feeMonthAgg[0]?.total || 0) + (incomeMonthAgg[0]?.total || 0);

    return sendSuccess(res, {
      data: {
        activeUsers,
        totalRoles,
        totalStudents,
        totalEmployees,
        totalTeachers,
        totalClasses,
        totalSections,
        genderBreakdown,
        todayStudentAttendance: { present: todayStudentPresent, marked: todayStudentMarked },
        todayStaffAttendance: { present: todayStaffPresent, marked: todayStaffMarked },
        attendanceTrend,
        feeCollectionToday: feeTodayAgg[0]?.total || 0,
        monthlyFeeCollection: feeMonthAgg[0]?.total || 0,
        outstandingFees: outstandingAgg[0]?.total || 0,
        feeRecoveryRate: financeOverview?.feeSummary?.collectionRate ?? 0,
        monthlyExpenses: monthlyTotalExpense,
        monthlyIncome: incomeMonthAgg[0]?.total || 0,
        monthlyTotalIncome,
        cashBankBalance: financeOverview?.balances?.totalBalance ?? 0,
        monthlyFinanceTrend: financeOverview?.monthlyTrend || [],
        inventoryAlertsCount: lowStockCount,
        pendingAdmissionsCount,
        pendingSalaryCount,
        transportStats: {
          totalVehicles,
          activeRoutes,
          assignedStudents: transportAssignedStudents
        },
        limits: req.tenant.limitsSnapshot,
        studentsByClass: classDist,
        recentActivities
      }
    });
  })
);

export default router;
