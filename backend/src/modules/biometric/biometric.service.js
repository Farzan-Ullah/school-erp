import { TenantRepository } from '../../repositories/TenantRepository.js';
import { BiometricDevice } from './biometricDevice.model.js';
import { BiometricEvent } from './biometricEvent.model.js';
import { AttendanceSyncJob } from './attendanceSyncJob.model.js';
import { Employee } from '../employees/employee.model.js';
import { StaffAttendance } from '../attendance/staffAttendance.model.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import { autoSyncAttendanceToPendingSalaries } from '../employees/salary.service.js';
import {
  calculateWorkingMinutes,
  processBiometricBatch,
  runDeviceSync
} from '../../../../biometric-service/index.js';

function createStoreCallbacks(tenantId) {
  const eventRepo = new TenantRepository(BiometricEvent, tenantId);
  const empRepo = new TenantRepository(Employee, tenantId);
  const attRepo = new TenantRepository(StaffAttendance, tenantId);
  const touchedMonths = new Map();

  function trackTouched(employeeId, date) {
    const monthKey = new Date(date).toISOString().slice(0, 7);
    if (!touchedMonths.has(monthKey)) touchedMonths.set(monthKey, new Set());
    touchedMonths.get(monthKey).add(String(employeeId));
  }

  return {
    async syncTouchedSalaries() {
      for (const [salaryMonth, empSet] of touchedMonths.entries()) {
        await autoSyncAttendanceToPendingSalaries({
          tenantId,
          salaryMonth,
          employeeIds: Array.from(empSet)
        });
      }
    },

    async saveEventIfUnique(eventDoc) {
      const existing = await eventRepo.findOne({
        deviceId: eventDoc.deviceId,
        eventHash: eventDoc.eventHash
      });
      if (existing) {
        return { duplicate: true, event: existing };
      }
      const created = await eventRepo.create(eventDoc);
      return { duplicate: false, event: created };
    },

    async findEmployeeByBiometricCode({ biometricCode }) {
      return empRepo.findOne({ biometricCode, isDeleted: false });
    },

    async upsertDailyStaffAttendance({ employeeId, date, punchTime }) {
      trackTouched(employeeId, date);
      const existing = await attRepo.findOne({ employeeId, date });
      const punch = new Date(punchTime);
      if (!existing) {
        return attRepo.create({
          employeeId,
          date,
          status: 'present',
          checkInAt: punch,
          checkOutAt: null,
          workingMinutes: 0,
          source: 'biometric'
        });
      }

      const checkInAt = existing.checkInAt && existing.checkInAt < punch ? existing.checkInAt : punch;
      const checkOutAt =
        existing.checkOutAt && existing.checkOutAt > punch
          ? existing.checkOutAt
          : punch > checkInAt
            ? punch
            : existing.checkOutAt;

      const workingMinutes = calculateWorkingMinutes(checkInAt, checkOutAt);
      return attRepo.updateOneById(existing._id, {
        $set: {
          status: existing.status === 'absent' ? 'present' : existing.status,
          checkInAt,
          checkOutAt,
          workingMinutes,
          source: 'biometric'
        }
      });
    }
  };
}

export async function ingestDeviceEvents({ tenantId, device, rawEvents, triggerType = 'local_agent' }) {
  const settings = await new TenantRepository(SchoolSettings, tenantId).findOne({});
  const timeZone = device.timezone || settings?.timezone || 'Asia/Kolkata';

  const jobRepo = new TenantRepository(AttendanceSyncJob, tenantId);
  const job = await jobRepo.create({
    deviceId: device._id,
    triggerType,
    status: 'running',
    startedAt: new Date()
  });

  const callbacks = createStoreCallbacks(tenantId);
  const summary = await processBiometricBatch({
    tenantId,
    device,
    rawEvents,
    timeZone,
    ...callbacks
  });
  await callbacks.syncTouchedSalaries();

  const deviceRepo = new TenantRepository(BiometricDevice, tenantId);
  await deviceRepo.updateOneById(device._id, {
    $set: { connectionStatus: 'online', lastSyncAt: new Date(), lastError: '' }
  });

  return jobRepo.updateOneById(job._id, {
    $set: {
      status: 'completed',
      fetchedCount: summary.fetchedCount,
      insertedCount: summary.insertedCount,
      duplicateCount: summary.duplicateCount,
      unmappedCount: summary.unmappedCount,
      completedAt: new Date()
    }
  });
}

export async function triggerManualDeviceSync({ tenantId, device }) {
  const settings = await new TenantRepository(SchoolSettings, tenantId).findOne({});
  const timeZone = device.timezone || settings?.timezone || 'Asia/Kolkata';

  const jobRepo = new TenantRepository(AttendanceSyncJob, tenantId);
  const job = await jobRepo.create({
    deviceId: device._id,
    triggerType: 'manual',
    status: 'running',
    startedAt: new Date()
  });

  const callbacks = createStoreCallbacks(tenantId);
  const result = await runDeviceSync({
    tenantId,
    device,
    timeZone,
    ...callbacks
  });
  await callbacks.syncTouchedSalaries();

  const deviceRepo = new TenantRepository(BiometricDevice, tenantId);
  await deviceRepo.updateOneById(device._id, {
    $set: {
      connectionStatus: result.status === 'completed' ? 'online' : 'error',
      lastSyncAt: new Date(),
      lastError: result.errorMessage || ''
    }
  });

  return jobRepo.updateOneById(job._id, {
    $set: {
      status: result.status,
      fetchedCount: result.summary.fetchedCount,
      insertedCount: result.summary.insertedCount,
      duplicateCount: result.summary.duplicateCount,
      unmappedCount: result.summary.unmappedCount,
      errorMessage: result.errorMessage || '',
      completedAt: new Date()
    }
  });
}
