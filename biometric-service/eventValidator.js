import crypto from 'node:crypto';

export function computeEventHash({ deviceId, biometricCode, punchTime, punchType = 'unknown' }) {
  const isoTime = new Date(punchTime).toISOString();
  const raw = `${String(deviceId)}::${String(biometricCode).trim()}::${isoTime}::${String(punchType).toLowerCase()}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function validatePunchEvent(rawEvent = {}, deviceId) {
  const biometricCode = String(rawEvent.biometricCode || rawEvent.userId || '').trim();
  if (!biometricCode) {
    return { valid: false, reason: 'Missing biometricCode' };
  }

  const parsedDate = new Date(rawEvent.punchTime || rawEvent.timestamp);
  if (Number.isNaN(parsedDate.getTime())) {
    return { valid: false, reason: 'Invalid punchTime timestamp' };
  }

  const normalizedType = ['in', 'out', 'unknown'].includes(String(rawEvent.punchType || '').toLowerCase())
    ? String(rawEvent.punchType).toLowerCase()
    : 'unknown';

  const eventHash = computeEventHash({
    deviceId,
    biometricCode,
    punchTime: parsedDate,
    punchType: normalizedType
  });

  return {
    valid: true,
    event: {
      biometricCode,
      punchTime: parsedDate,
      punchType: normalizedType,
      eventHash,
      rawPayload: rawEvent
    }
  };
}
