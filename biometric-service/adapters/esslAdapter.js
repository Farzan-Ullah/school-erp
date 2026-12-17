import { BaseBiometricAdapter } from './baseAdapter.js';

/**
 * eSSL biometric device adapter placeholder.
 */
export class EsslAdapter extends BaseBiometricAdapter {
  async connect() {
    if (!this.deviceConfig.ipAddress || !this.deviceConfig.port) {
      throw new Error('eSSL adapter requires ipAddress and port');
    }
    this.connected = true;
    return { connected: true, protocol: 'essl-placeholder' };
  }

  async getDeviceInfo() {
    return {
      manufacturer: 'essl',
      model: this.deviceConfig.model || 'eSSL-Placeholder',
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
