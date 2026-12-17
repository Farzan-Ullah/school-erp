import { Router } from 'express';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import { Student } from '../students/student.model.js';
import { StudentAttendance } from '../attendance/studentAttendance.model.js';
import { FeePayment } from '../fees/feePayment.model.js';
import { Expense } from '../accounts/expense.model.js';
import { InventoryItem } from '../inventory/inventoryItem.model.js';
import { StudentTransportAssignment } from '../transport/studentTransportAssignment.model.js';
import { buildReportExcelBuffer, buildReportPdfBuffer } from './reports.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';

const router = Router();

router.use(requireActiveTenant, authenticateTenant);

async function sendFormattedReport({ req, res, filenameBase, title, columns, rows }) {
  const format = String(req.query.format || 'json').toLowerCase();
  if (format === 'json') {
    return sendSuccess(res, { data: { title, columns, rows } });
  }

  const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
  const schoolName = settings?.schoolName || req.tenant.name;

  if (format === 'xlsx') {
    const buffer = await buildReportExcelBuffer({ schoolName, title, columns, rows });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.xlsx"`);
    return res.send(buffer);
  }

  if (format === 'pdf') {
    const buffer = await buildReportPdfBuffer({
      tenant: req.tenant,
      settings,
      title,
      columns,
      rows
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filenameBase}.pdf"`);
    return res.send(buffer);
  }

  return sendSuccess(res, { data: { title, columns, rows } });
}

// Unified Reports (/reports/*)
router.get(
  '/reports/students',
  authorize('reports:view'),
  asyncHandler(async (req, res) => {
    const filter = { isDeleted: false };
    if (req.query.classId) filter.currentClassId = req.query.classId;
    if (req.query.status) filter.status = req.query.status;

    const students = await new TenantRepository(Student, req.tenant._id).find(filter, {
      sort: { admissionNumber: 1 },
      limit: 2000,
      populate: [
        { path: 'currentClassId', select: 'name' },
        { path: 'currentSectionId', select: 'name' }
      ]
    });

    const columns = [
      { header: 'Adm No', key: 'admissionNumber', width: 16 },
      { header: 'Student Name', key: 'name', width: 24 },
      { header: 'Class', key: 'className', width: 14 },
      { header: 'Section', key: 'sectionName', width: 10 },
      { header: 'Gender', key: 'gender', width: 10 },
      { header: 'Status', key: 'status', width: 12 }
    ];
    const rows = students.map((s) => ({
      admissionNumber: s.admissionNumber,
      name: `${s.firstName} ${s.lastName || ''}`.trim(),
      className: s.currentClassId?.name || '—',
      sectionName: s.currentSectionId?.name || '—',
      gender: s.gender,
      status: s.status
    }));

    return sendFormattedReport({
      req,
      res,
      filenameBase: 'students-report',
      title: 'Student Directory Report',
      columns,
      rows
    });
  })
);

router.get(
  '/reports/attendance',
  authorize('reports:view'),
  asyncHandler(async (req, res) => {
    const summary = await new TenantRepository(StudentAttendance, req.tenant._id).aggregate([
      { $match: {} },
      {
        $group: {
          _id: '$studentId',
          totalDays: { $sum: 1 },
          presentDays: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } },
          absentDays: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } }
        }
      },
      {
        $lookup: { from: 'students', localField: '_id', foreignField: '_id', as: 'student' }
      },
      { $unwind: '$student' }
    ]);

    const columns = [
      { header: 'Adm No', key: 'admissionNumber', width: 16 },
      { header: 'Student Name', key: 'name', width: 24 },
      { header: 'Present', key: 'presentDays', width: 12 },
      { header: 'Absent', key: 'absentDays', width: 12 },
      { header: 'Total Days', key: 'totalDays', width: 12 },
      { header: 'Percent', key: 'percent', width: 12 }
    ];
    const rows = summary.map((r) => ({
      admissionNumber: r.student.admissionNumber,
      name: `${r.student.firstName} ${r.student.lastName || ''}`.trim(),
      presentDays: r.presentDays,
      absentDays: r.absentDays,
      totalDays: r.totalDays,
      percent: `${r.totalDays ? ((r.presentDays / r.totalDays) * 100).toFixed(1) : '0.0'}%`
    }));

    return sendFormattedReport({
      req,
      res,
      filenameBase: 'attendance-report',
      title: 'Student Attendance Summary Report',
      columns,
      rows
    });
  })
);

router.get(
  '/reports/fees',
  authorize('reports:view'),
  asyncHandler(async (req, res) => {
    const payments = await new TenantRepository(FeePayment, req.tenant._id).find(
      {},
      {
        sort: { paymentDate: -1 },
        limit: 2000,
        populate: { path: 'studentId', select: 'admissionNumber firstName lastName' }
      }
    );

    const columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Adm No', key: 'admissionNumber', width: 16 },
      { header: 'Student', key: 'student', width: 24 },
      { header: 'Method', key: 'method', width: 14 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'Status', key: 'status', width: 12 }
    ];
    const rows = payments.map((p) => ({
      date: new Date(p.paymentDate).toISOString().slice(0, 10),
      admissionNumber: p.studentId?.admissionNumber || '—',
      student: `${p.studentId?.firstName || ''} ${p.studentId?.lastName || ''}`.trim(),
      method: p.paymentMethod.toUpperCase(),
      amount: p.amount,
      status: p.status
    }));

    return sendFormattedReport({
      req,
      res,
      filenameBase: 'fee-collection-report',
      title: 'Fee Collection Report',
      columns,
      rows
    });
  })
);

router.get(
  '/reports/expenses',
  authorize('reports:view'),
  asyncHandler(async (req, res) => {
    const expenses = await new TenantRepository(Expense, req.tenant._id).find(
      {},
      {
        sort: { expenseDate: -1 },
        limit: 2000,
        populate: { path: 'expenseCategoryId', select: 'name' }
      }
    );

    const columns = [
      { header: 'Voucher', key: 'voucherNumber', width: 18 },
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Title', key: 'title', width: 26 },
      { header: 'Category', key: 'category', width: 18 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'Status', key: 'status', width: 12 }
    ];
    const rows = expenses.map((e) => ({
      voucherNumber: e.voucherNumber,
      date: new Date(e.expenseDate).toISOString().slice(0, 10),
      title: e.title,
      category: e.expenseCategoryId?.name || '—',
      amount: e.amount,
      status: e.status
    }));

    return sendFormattedReport({
      req,
      res,
      filenameBase: 'expenses-report',
      title: 'School Expenses Report',
      columns,
      rows
    });
  })
);

router.get(
  '/reports/inventory',
  authorize('reports:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(InventoryItem, req.tenant._id).find(
      { isActive: true },
      { sort: { name: 1 }, limit: 2000, populate: { path: 'categoryId', select: 'name' } }
    );

    const columns = [
      { header: 'SKU', key: 'sku', width: 16 },
      { header: 'Item', key: 'name', width: 26 },
      { header: 'Category', key: 'category', width: 18 },
      { header: 'Stock', key: 'currentStock', width: 12 },
      { header: 'Min Level', key: 'minStockLevel', width: 12 },
      { header: 'Alert', key: 'alert', width: 12 }
    ];
    const rows = items.map((i) => ({
      sku: i.sku,
      name: i.name,
      category: i.categoryId?.name || '—',
      currentStock: i.currentStock,
      minStockLevel: i.minStockLevel,
      alert: i.currentStock <= i.minStockLevel ? 'LOW' : 'OK'
    }));

    return sendFormattedReport({
      req,
      res,
      filenameBase: 'inventory-stock-report',
      title: 'Inventory Stock Report',
      columns,
      rows
    });
  })
);

router.get(
  '/reports/transport',
  authorize('reports:view'),
  asyncHandler(async (req, res) => {
    const assignments = await new TenantRepository(StudentTransportAssignment, req.tenant._id).find(
      { status: 'active' },
      {
        limit: 2000,
        populate: [
          { path: 'studentId', select: 'admissionNumber firstName lastName' },
          { path: 'routeId', select: 'routeCode name' },
          { path: 'stopId', select: 'stopName pickupTime dropTime monthlyFee' }
        ]
      }
    );

    const columns = [
      { header: 'Adm No', key: 'admissionNumber', width: 16 },
      { header: 'Student', key: 'student', width: 24 },
      { header: 'Route', key: 'route', width: 20 },
      { header: 'Stop', key: 'stop', width: 20 },
      { header: 'Pickup', key: 'pickupTime', width: 12 },
      { header: 'Monthly Fee', key: 'monthlyFee', width: 14 }
    ];
    const rows = assignments.map((a) => ({
      admissionNumber: a.studentId?.admissionNumber || '—',
      student: `${a.studentId?.firstName || ''} ${a.studentId?.lastName || ''}`.trim(),
      route: a.routeId?.name || '—',
      stop: a.stopId?.stopName || '—',
      pickupTime: a.stopId?.pickupTime || '—',
      monthlyFee: a.stopId?.monthlyFee ?? 0
    }));

    return sendFormattedReport({
      req,
      res,
      filenameBase: 'transport-roster-report',
      title: 'Transport Route Student Roster',
      columns,
      rows
    });
  })
);

// Dashboard analytics endpoints
router.get(
  '/dashboard/attendance',
  authorize('dashboard:view'),
  asyncHandler(async (req, res) => {
    const trends = await new TenantRepository(StudentAttendance, req.tenant._id).aggregate([
      { $match: {} },
      {
        $group: {
          _id: '$date',
          present: { $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } }
        }
      },
      { $sort: { _id: -1 } },
      { $limit: 14 }
    ]);
    return sendSuccess(res, { data: trends.reverse() });
  })
);

router.get(
  '/dashboard/fees',
  authorize('dashboard:view'),
  asyncHandler(async (req, res) => {
    const byMethod = await new TenantRepository(FeePayment, req.tenant._id).aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: '$paymentMethod', total: { $sum: '$amount' } } }
    ]);
    return sendSuccess(res, { data: byMethod });
  })
);

router.get(
  '/dashboard/expenses',
  authorize('dashboard:view'),
  asyncHandler(async (req, res) => {
    const byStatus = await new TenantRepository(Expense, req.tenant._id).aggregate([
      { $match: { status: 'recorded' } },
      { $group: { _id: '$paymentMethod', total: { $sum: '$amount' } } }
    ]);
    return sendSuccess(res, { data: byStatus });
  })
);

export default router;
