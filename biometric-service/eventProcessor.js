import { validatePunchEvent } from './eventValidator.js';
import { mapBiometricCodeToEmployee } from './employeeMapper.js';

/**
 * Normalizes a punch Date into UTC midnight for the configured school timezone.
 */
export function normalizeDateInTimezone(dateInput, timeZone = 'Asia/Kolkata') {
  const date = new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return new Date(`${y}-${m}-${d}T00:00:00.000Z`);
}

export function calculateWorkingMinutes(checkInAt, checkOutAt) {
  if (!checkInAt || !checkOutAt) return 0;
  const diffMs = new Date(checkOutAt).getTime() - new Date(checkInAt).getTime();
  return diffMs > 0 ? Math.round(diffMs / 60000) : 0;
}

/**
 * Processes a batch of raw biometric punch events for a single tenant & device.
 * Dependencies are injected to keep biometric-service decoupled from Mongoose internals.
 */
export async function processBiometricBatch({
  tenantId,
  device,
  rawEvents = [],
  timeZone = 'Asia/Kolkata',
  saveEventIfUnique,
  findEmployeeByBiometricCode,
  upsertDailyStaffAttendance
}) {
  const summary = {
    fetchedCount: rawEvents.length,
    insertedCount: 0,
    duplicateCount: 0,
    unmappedCount: 0,
    invalidCount: 0
  };

  for (const raw of rawEvents) {
    const validation = validatePunchEvent(raw, device._id);
    if (!validation.valid) {
      summary.invalidCount += 1;
      continue;
    }

    const { biometricCode, punchTime, punchType, eventHash, rawPayload } = validation.event;

    const employee = await mapBiometricCodeToEmployee({
      tenantId,
      biometricCode,
      findEmployeeByBiometricCode
    });

    const processedStatus = employee ? 'processed' : 'unmapped';

    const saveResult = await saveEventIfUnique({
      tenantId,
      deviceId: device._id,
      eventHash,
      biometricCode,
      employeeId: employee?._id || null,
      punchTime,
      punchType,
      rawPayload,
      processedStatus
    });

    if (saveResult.duplicate) {
      summary.duplicateCount += 1;
      continue;
    }

    summary.insertedCount += 1;

    if (!employee) {
      summary.unmappedCount += 1;
      continue;
    }

    const normalizedDate = normalizeDateInTimezone(punchTime, device.timezone || timeZone);
    await upsertDailyStaffAttendance({
      tenantId,
      employeeId: employee._id,
      date: normalizedDate,
      punchTime
    });
  }

  return summary;
}
