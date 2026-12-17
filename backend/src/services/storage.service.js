import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { File } from '../modules/files/file.model.js';
import { TenantRepository } from '../repositories/TenantRepository.js';
import { forbidden, notFound } from '../utils/AppError.js';

const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');

function sanitizeExt(originalName = '') {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '');
  return ext || '.bin';
}

export async function savePrivateFile({
  tenantId,
  buffer,
  originalName,
  mimeType,
  module = 'general',
  uploadedBy = null
}) {
  const safeId = crypto.randomUUID();
  const ext = sanitizeExt(originalName);
  const storageKey = `tenants/${String(tenantId)}/${module}/${safeId}${ext}`;
  const fullPath = path.join(STORAGE_ROOT, storageKey);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);

  const fileRepo = new TenantRepository(File, tenantId);
  return fileRepo.create({
    storageProvider: 'local',
    storageKey,
    originalName,
    mimeType,
    sizeBytes: buffer.length,
    module,
    visibility: 'private',
    uploadedBy
  });
}

export async function readPrivateFileBuffer({ tenantId, fileId }) {
  const fileRepo = new TenantRepository(File, tenantId);
  const file = await fileRepo.findById(fileId);
  if (!file) throw notFound('File not found');

  if (!file.storageKey.startsWith(`tenants/${String(tenantId)}/`)) {
    throw forbidden('Cross-tenant file access rejected', 'CROSS_TENANT_FORBIDDEN');
  }

  const fullPath = path.join(STORAGE_ROOT, file.storageKey);
  const buffer = await fs.readFile(fullPath);
  return { file, buffer };
}

export function createSignedDownloadToken({ tenantId, fileId, expiresIn = '5m' }) {
  return jwt.sign(
    {
      purpose: 'file_download',
      tenantId: String(tenantId),
      fileId: String(fileId)
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn }
  );
}

export function verifySignedDownloadToken({ token, expectedTenantId }) {
  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    throw forbidden('Invalid or expired download link', 'INVALID_DOWNLOAD_TOKEN');
  }
  if (decoded.purpose !== 'file_download') {
    throw forbidden('Invalid download token purpose');
  }
  if (String(decoded.tenantId) !== String(expectedTenantId)) {
    throw forbidden('Cross-tenant download token rejected', 'CROSS_TENANT_FORBIDDEN');
  }
  return decoded;
}
