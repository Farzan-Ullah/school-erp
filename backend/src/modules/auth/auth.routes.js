import { Router } from 'express';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  resetPasswordSchema
} from './auth.validation.js';
import * as authController from './auth.controller.js';

const router = Router();

router.use(requireActiveTenant);

router.post('/login', validate({ body: loginSchema }), authController.login);
router.post('/refresh', validate({ body: refreshSchema }), authController.refresh);
router.post('/forgot-password', validate({ body: forgotPasswordSchema }), authController.forgotPassword);
router.post('/reset-password', validate({ body: resetPasswordSchema }), authController.resetPassword);

router.use(authenticateTenant);

router.post('/logout', authController.logout);
router.get('/me', authController.me);
router.get('/permissions', authController.permissions);
router.post('/change-password', validate({ body: changePasswordSchema }), authController.changePassword);

export default router;
