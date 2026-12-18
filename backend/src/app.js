import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { swaggerSpec } from './config/swagger.js';
import { resolveHostContext } from './middleware/resolveTenant.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import platformRoutes from './modules/platform/platform.routes.js';
import publicRoutes from './modules/platform/public.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import schoolRoutes from './modules/tenants/school.routes.js';
import rolesRoutes from './modules/roles/roles.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import academicsRoutes from './modules/academics/academics.routes.js';
import employeesRoutes from './modules/employees/employees.routes.js';
import studentsRoutes from './modules/students/students.routes.js';
import filesRoutes from './modules/files/files.routes.js';
import attendanceRoutes from './modules/attendance/attendance.routes.js';
import biometricRoutes from './modules/biometric/biometric.routes.js';
import feesRoutes from './modules/fees/fees.routes.js';
import accountsRoutes from './modules/accounts/accounts.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import transportRoutes from './modules/transport/transport.routes.js';
import admissionsRoutes from './modules/admissions/admissions.routes.js';
import timetableRoutes from './modules/academics/timetable.routes.js';
import examinationsRoutes from './modules/examinations/examinations.routes.js';
import homeworkRoutes from './modules/homework/homework.routes.js';
import parentRoutes from './modules/parent/parent.routes.js';
import notificationRoutes from './modules/notifications/notification.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (env.NODE_ENV === 'test' || env.NODE_ENV === 'development') {
    if (/^https?:\/\/([a-z0-9-]+\.)?localhost(:\d+)?$/i.test(origin)) {
      return true;
    }
  }
  return env.CORS_ALLOWED_ORIGINS.some((pattern) => {
    if (pattern.includes('*')) {
      const regex = new RegExp(`^${pattern.replace(/\./g, '\\.').replace(/\*/g, '[a-z0-9-]+')}$`, 'i');
      return regex.test(origin);
    }
    return pattern === origin;
  });
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin)) return callback(null, true);
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 10000 : 600,
    standardHeaders: true,
    legacyHeaders: false
  });
  app.use('/api', globalLimiter);

  app.get('/health', (_req, res) => {
    res.json({ success: true, status: 'ok', service: env.APP_NAME, dbReady: app.get('dbReady') ?? true });
  });

  if (env.SWAGGER_ENABLED) {
    app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  }

  // Tenant / Platform / Public host resolution on all /api/v1 routes
  const v1Router = express.Router();
  v1Router.use(async (req, _res, next) => {
    const readyPromise = req.app.get('readyPromise');
    if (readyPromise) {
      try {
        await readyPromise;
      } catch (err) {
        return next(err);
      }
    }
    return next();
  });
  v1Router.use(resolveHostContext);

  v1Router.use('/public', publicRoutes);
  v1Router.use('/platform', platformRoutes);
  v1Router.use('/auth', authRoutes);
  v1Router.use('/files', filesRoutes);
  v1Router.use('/biometric', biometricRoutes);
  v1Router.use('/', schoolRoutes);
  v1Router.use('/', rolesRoutes);
  v1Router.use('/', usersRoutes);
  v1Router.use('/', academicsRoutes);
  v1Router.use('/', employeesRoutes);
  v1Router.use('/', studentsRoutes);
  v1Router.use('/', attendanceRoutes);
  v1Router.use('/', feesRoutes);
  v1Router.use('/', accountsRoutes);
  v1Router.use('/', inventoryRoutes);
  v1Router.use('/', transportRoutes);
  v1Router.use('/', admissionsRoutes);
  v1Router.use('/', timetableRoutes);
  v1Router.use('/', examinationsRoutes);
  v1Router.use('/', homeworkRoutes);
  v1Router.use('/', parentRoutes);
  v1Router.use('/', notificationRoutes);
  v1Router.use('/', reportsRoutes);

  app.use('/api/v1', v1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
