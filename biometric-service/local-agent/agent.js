import { createDeviceAdapter } from '../deviceManager.js';
import { OfflineEventQueue } from './offlineQueue.js';

const config = {
  cloudApiUrl: process.env.CLOUD_API_URL || 'http://sunrise.localhost:5000/api/v1',
  deviceId: process.env.DEVICE_ID || '',
  deviceSecret: process.env.DEVICE_API_SECRET || '',
  manufacturer: process.env.DEVICE_MANUFACTURER || 'zkteco',
  ipAddress: process.env.DEVICE_IP || '192.168.1.201',
  port: Number(process.env.DEVICE_PORT || 4370),
  syncIntervalMs: Number(process.env.SYNC_INTERVAL_MS || 60000),
  offlineQueuePath: process.env.OFFLINE_QUEUE_PATH || './data/pending-events.json'
};

const queue = new OfflineEventQueue(config.offlineQueuePath);

async function pushEventsToCloud(events) {
  const response = await fetch(`${config.cloudApiUrl}/biometric/events/ingest`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-Id': config.deviceId,
      'X-Device-Secret': config.deviceSecret
    },
    body: JSON.stringify({ events })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Cloud ingest failed (${response.status}): ${text}`);
  }
  return response.json();
}

export async function runAgentCycle() {
  const adapter = createDeviceAdapter({
    manufacturer: config.manufacturer,
    ipAddress: config.ipAddress,
    port: config.port
  });

  let fetched = [];
  try {
    await adapter.connect();
    fetched = await adapter.fetchAttendanceLogs();
    await adapter.disconnect();
  } catch (err) {
    console.error('[LocalAgent] Device read failed:', err.message);
  }

  if (fetched.length > 0) {
    await queue.enqueue(fetched);
  }

  const flushResult = await queue.flush(pushEventsToCloud);
  console.log('[LocalAgent] Sync cycle:', flushResult);
  return flushResult;
}

const isDirectRun = process.argv[1] && process.argv[1].endsWith('agent.js');
if (isDirectRun) {
  if (!config.deviceId || !config.deviceSecret) {
    console.error('DEVICE_ID and DEVICE_API_SECRET are required');
    process.exit(1);
  }
  runAgentCycle();
  setInterval(runAgentCycle, config.syncIntervalMs);
}
