import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { seedPlatformData } from './database/seedPlatform.js';
import { createApp } from './app.js';

async function bootstrap() {
  const app = createApp();
  app.set('dbReady', false);

  const readyPromise = (async () => {
    await connectDatabase();
    await seedPlatformData();
    app.set('dbReady', true);
    logger.info('Database and platform seed ready');
  })();
  app.set('readyPromise', readyPromise);

  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: true,
      credentials: true
    }
  });

  // Strict tenant-scoped Socket.IO authentication
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
      if (decoded.realm !== 'tenant' || !decoded.tenantId) {
        return next(new Error('Tenant socket token required'));
      }
      socket.userId = decoded.sub;
      socket.tenantId = decoded.tenantId;
      return next();
    } catch {
      return next(new Error('Invalid socket token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`tenant:${socket.tenantId}`);
    socket.join(`tenant:${socket.tenantId}:user:${socket.userId}`);
  });

  app.set('io', io);

  server.listen(env.PORT, '0.0.0.0', () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, `${env.APP_NAME} backend listening`);
  });

  readyPromise.catch((err) => {
    logger.error({ err }, 'Fatal startup error');
    process.exit(1);
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down gracefully');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
