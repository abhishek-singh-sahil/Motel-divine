import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import hpp from 'hpp';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { emitHotelEvent } from './realtime/socketServer.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import channelsRoutes from './routes/channelsRoutes.js';
import crmRoutes from './routes/crmRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import financeRoutes from './routes/financeRoutes.js';
import hallRoutes from './routes/hallRoutes.js';
import posRoutes from './routes/posRoutes.js';
import receptionScanRoutes from './routes/receptionScanRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.NODE_ENV === 'production' ? env.FRONTEND_URL : true,
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(hpp());
  app.use(cookieParser());

  // Accept XML for ResAvenue OTA webhooks
  app.use('/api/channels/webhooks/resavenue', express.text({ type: ['application/xml', 'text/xml', '*/*'], limit: '1mb' }));
  app.use('/api/reception-scan', express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  app.use(
    '/api/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'hospitality-hms-backend', timestamp: new Date().toISOString() });
  });

  // Global realtime broadcast on any successful data mutation (no page reload needed)
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.path.startsWith('/auth')) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          emitHotelEvent('hms:mutated', {
            path: req.originalUrl,
            method: req.method,
            at: Date.now(),
          });
        }
      });
    }
    next();
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/halls', hallRoutes);
  app.use('/api/pos', posRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/crm', crmRoutes);
  app.use('/api/channels', channelsRoutes);
  app.use('/api/reception-scan', receptionScanRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });
  });

  app.use(errorHandler);
  return app;
}
