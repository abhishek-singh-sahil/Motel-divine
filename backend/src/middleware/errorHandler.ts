import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    if (err.details instanceof ZodError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          issues: err.details.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      });
      return;
    }
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }

  // Map CORS origin rejections cleanly to 403
  if (err instanceof Error && err.message === 'Origin not allowed by CORS') {
    res.status(403).json({
      error: { code: 'CORS_FORBIDDEN', message: 'Origin is not allowed by CORS policy' },
    });
    return;
  }

  // Handle oversized JSON payloads safely (DoS mitigation)
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.too.large'
  ) {
    res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds the allowed size limit' },
    });
    return;
  }

  // Map known Prisma errors cleanly without leaking internal SQL/table details
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        error: { code: 'CONFLICT', message: 'A record with this unique value already exists' },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Requested record was not found' },
      });
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json({
        error: { code: 'INVALID_REFERENCE', message: 'Referenced record does not exist' },
      });
      return;
    }
  }

  logger.error({ err, path: req.path, method: req.method }, 'Unhandled server error');
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
  });
}
