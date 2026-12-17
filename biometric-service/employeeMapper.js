/**
 * Maps a device biometricCode to a tenant employee using an injected lookup function.
 */
export async function mapBiometricCodeToEmployee({ tenantId, biometricCode, findEmployeeByBiometricCode }) {
  if (!biometricCode || typeof findEmployeeByBiometricCode !== 'function') {
    return null;
  }
  return findEmployeeByBiometricCode({ tenantId, biometricCode: String(biometricCode).trim() });
}
