import { createDeviceAdapter } from './deviceManager.js';
import { processBiometricBatch } from './eventProcessor.js';

export async function runDeviceSync({
  tenantId,
  device,
  timeZone,
  saveEventIfUnique,
  findEmployeeByBiometricCode,
  upsertDailyStaffAttendance
}) {
  const adapter = createDeviceAdapter(device);
  try {
    await adapter.connect();
    const rawEvents = await adapter.fetchAttendanceLogs(device.lastSyncAt || null);
    const summary = await processBiometricBatch({
      tenantId,
      device,
      rawEvents,
      timeZone,
      saveEventIfUnique,
      findEmployeeByBiometricCode,
      upsertDailyStaffAttendance
    });
    await adapter.disconnect();
    return { status: 'completed', summary };
  } catch (err) {
    await adapter.disconnect().catch(() => {});
    return {
      status: 'failed',
      errorMessage: err.message,
      summary: {
        fetchedCount: 0,
        insertedCount: 0,
        duplicateCount: 0,
        unmappedCount: 0,
        invalidCount: 0
      }
    };
  }
}
