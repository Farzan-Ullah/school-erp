import { Router } from 'express';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorizeAny } from '../../middleware/authorize.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { File } from './file.model.js';
import {
  createSignedDownloadToken,
  readPrivateFileBuffer,
  verifySignedDownloadToken
} from '../../services/storage.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { notFound } from '../../utils/AppError.js';

const router = Router();

router.use(requireActiveTenant);

// Time-limited signed download endpoint (token verified against req.tenant._id)
router.get(
  '/signed/:token',
  asyncHandler(async (req, res) => {
    const decoded = verifySignedDownloadToken({
      token: req.params.token,
      expectedTenantId: req.tenant._id
    });
    const { file, buffer } = await readPrivateFileBuffer({
      tenantId: req.tenant._id,
      fileId: decoded.fileId
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.originalName)}"`);
    return res.send(buffer);
  })
);

router.use(authenticateTenant);

router.get(
  '/:id/download-url',
  authorizeAny('students:view', 'employees:view', 'school_settings:view', 'reports:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(File, req.tenant._id);
    const file = await repo.findById(req.params.id);
    if (!file) throw notFound('File not found');

    const token = createSignedDownloadToken({ tenantId: req.tenant._id, fileId: file._id });
    return sendSuccess(res, {
      data: {
        fileId: file._id,
        originalName: file.originalName,
        mimeType: file.mimeType,
        downloadUrl: `/api/v1/files/signed/${token}`,
        expiresInSeconds: 300
      }
    });
  })
);

export default router;
