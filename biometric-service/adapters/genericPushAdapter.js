import { BaseBiometricAdapter } from './baseAdapter.js';

/**
 * Generic HTTP/Webhook push adapter for devices or local agents pushing logs to cloud API.
 */
export class GenericPushAdapter extends BaseBiometricAdapter {
  async connect() {
    this.connected = true;
    return { connected: true, protocol: 'generic-push' };
  }

  async getDeviceInfo() {
    return {
      manufacturer: 'generic_push',
      model: this.deviceConfig.model || 'Push-Gateway',
      serialNumber: this.deviceConfig.serialNumber || '',
      firmware: 'push-v1'
    };
  }

  async fetchAttendanceLogs() {
    return [];
  }
}
