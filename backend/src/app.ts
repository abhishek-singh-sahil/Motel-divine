import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import hpp from 'hpp';
import { pinoHttp } from 'pino-http';
import { env, getAllowedOrigins } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { emitHotelEvent } from './realtime/socketServer.js';
import { getUploadsRootDir } from './services/localStorageService.js';
import { notifyGuestPortalFromApiPath } from './services/guestPortalService.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import channelsRoutes from './routes/channelsRoutes.js';
import crmRoutes from './routes/crmRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import financeRoutes from './routes/financeRoutes.js';
import guestPortalRoutes from './routes/guestPortalRoutes.js';
import hallRoutes from './routes/hallRoutes.js';
import posRoutes from './routes/posRoutes.js';
import receptionScanRoutes from './routes/receptionScanRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import { processResAvenueWebhook } from './services/resavenueService.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  const allowedOrigins = getAllowedOrigins();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true); // curl / server webhooks / mobile native
        if (env.NODE_ENV !== 'production') return callback(null, true);
        if (allowedOrigins.includes(origin.replace(/\/$/, ''))) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(hpp());
  app.use(cookieParser());

  // Global DoS rate limiter across all /api routes
  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down.' } },
    }),
  );

  // Accept XML for ResAvenue OTA webhooks (strictly capped at 512 KB)
  app.use(
    ['/api/channels/webhooks/resavenue', '/webapi/bookings-update'],
    express.text({ type: ['application/xml', 'text/xml', '*/*'], limit: '512kb' }),
  );
  app.use(
    '/webapi/bookings-update',
    rateLimit({
      windowMs: 60 * 1000,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  // Reception scan allows cropped card JPEG payloads (capped at 8 MB)
  app.use('/api/reception-scan', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  // Strict targeted rate limiters for sensitive / public endpoints (DoS & brute-force prevention)
  app.use(
    '/api/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many login attempts. Try again later.' } },
    }),
  );
  app.use(
    '/api/channels/public/room/:token/verify',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 12,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many verification attempts. Try again later.' } },
    }),
  );
  app.use(
    '/api/channels/public',
    rateLimit({
      windowMs: 60 * 1000,
      max: 45,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  app.use(
    '/api/guest-portal',
    rateLimit({
      windowMs: 60 * 1000,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please wait a moment.' } },
    }),
  );
  app.use(
    '/api/uploads',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 40,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  // Serve locally stored compressed uploads (Nginx also serves /uploads/ directly in production)
  app.use(
    '/uploads',
    express.static(getUploadsRootDir(), {
      maxAge: '365d',
      immutable: true,
      index: false,
      dotfiles: 'ignore',
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'hospitality-hms-backend', timestamp: new Date().toISOString() });
  });

  // Exact legacy ResAvenue endpoint path compatibility (from ResAvenue email chain)
  app.post('/webapi/bookings-update', async (req, res, next) => {
    try {
      const rawXml = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? '');
      const result = await processResAvenueWebhook(rawXml);
      res.status(result.statusCode).type('application/xml').send(result.xmlResponse);
    } catch (err) {
      next(err);
    }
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
          void notifyGuestPortalFromApiPath(req.originalUrl);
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
  app.use('/api/guest-portal', guestPortalRoutes);
  app.use('/api/reception-scan', receptionScanRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });
  });

  app.use(errorHandler);
  return app;
}
