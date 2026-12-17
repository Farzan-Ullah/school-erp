/**
 * Base biometric device adapter interface.
 * Concrete manufacturer adapters extend this class and remain integration
 * placeholders until verified against physical hardware or vendor SDKs.
 */
export class BaseBiometricAdapter {
  constructor(deviceConfig = {}) {
    this.deviceConfig = deviceConfig;
    this.connected = false;
  }

  async connect() {
    throw new Error(`${this.constructor.name}.connect() must be implemented`);
  }

  async disconnect() {
    this.connected = false;
  }

  async getDeviceInfo() {
    throw new Error(`${this.constructor.name}.getDeviceInfo() must be implemented`);
  }

  async fetchAttendanceLogs(_sinceDate = null) {
    throw new Error(`${this.constructor.name}.fetchAttendanceLogs() must be implemented`);
  }

  async getConnectionStatus() {
    return {
      connected: this.connected,
      manufacturer: this.deviceConfig.manufacturer || 'unknown',
      serialNumber: this.deviceConfig.serialNumber || '',
      verifiedHardware: false
    };
  }
}
