import { ZKTecoAdapter } from './adapters/zktecoAdapter.js';
import { RealtimeAdapter } from './adapters/realtimeAdapter.js';
import { EsslAdapter } from './adapters/esslAdapter.js';
import { GenericPushAdapter } from './adapters/genericPushAdapter.js';

const ADAPTER_REGISTRY = {
  zkteco: ZKTecoAdapter,
  realtime: RealtimeAdapter,
  essl: EsslAdapter,
  generic_push: GenericPushAdapter
};

export function createDeviceAdapter(deviceConfig) {
  const key = String(deviceConfig?.manufacturer || '').toLowerCase();
  const AdapterClass = ADAPTER_REGISTRY[key];
  if (!AdapterClass) {
    throw new Error(`Unsupported biometric manufacturer: ${deviceConfig?.manufacturer}`);
  }
  return new AdapterClass(deviceConfig);
}

export async function testDeviceConnection(deviceConfig) {
  const adapter = createDeviceAdapter(deviceConfig);
  await adapter.connect();
  const info = await adapter.getDeviceInfo();
  const status = await adapter.getConnectionStatus();
  await adapter.disconnect();
  return { info, status };
}
