import { BaseBiometricAdapter } from './baseAdapter.js';

/**
 * ZKTeco biometric device adapter placeholder (TCP/IP pull / ADMS).
 * Physical device communication requires vendor SDK or ZKTeco protocol driver.
 */
export class ZKTecoAdapter extends BaseBiometricAdapter {
  async connect() {
    if (!this.deviceConfig.ipAddress || !this.deviceConfig.port) {
      throw new Error('ZKTeco adapter requires ipAddress and port');
    }
    this.connected = true;
    return { connected: true, protocol: 'zkteco-tcp-placeholder' };
  }

  async getDeviceInfo() {
    return {
      manufacturer: 'zkteco',
      model: this.deviceConfig.model || 'ZKTeco-Placeholder',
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
