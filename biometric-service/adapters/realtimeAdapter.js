import { BaseBiometricAdapter } from './baseAdapter.js';

/**
 * Realtime biometrics adapter placeholder (REST / TCP LAN).
 */
export class RealtimeAdapter extends BaseBiometricAdapter {
  async connect() {
    if (!this.deviceConfig.ipAddress) {
      throw new Error('Realtime adapter requires ipAddress');
    }
    this.connected = true;
    return { connected: true, protocol: 'realtime-placeholder' };
  }

  async getDeviceInfo() {
    return {
      manufacturer: 'realtime',
      model: this.deviceConfig.model || 'Realtime-Placeholder',
      serialNumber: this.deviceConfig.serialNumber || '',
      firmware: 'placeholder-unverified'
    };
  }

  async fetchAttendanceLogs(_sinceDate = null) {
    if (!this.connected) {
      await this.connect();
    }
    return [];
  }
}
