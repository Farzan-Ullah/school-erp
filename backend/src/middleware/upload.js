import multer from 'multer';
import { badRequest } from '../utils/AppError.js';

const ALLOWED_DOCUMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv'
]);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function createUploadMiddleware({ imagesOnly = false, maxMb = 5 } = {}) {
  const allowed = imagesOnly ? ALLOWED_IMAGE_MIMES : ALLOWED_DOCUMENT_MIMES;
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxMb * 1024 * 1024 },
    fileFilter(_req, file, cb) {
      if (!allowed.has(file.mimetype)) {
        return cb(badRequest(`Unsupported file type: ${file.mimetype}`, null, 'UNSUPPORTED_FILE_TYPE'));
      }
      return cb(null, true);
    }
  });
}
