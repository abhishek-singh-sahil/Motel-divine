import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import { env } from '../config/env.js';
import { getStoredBusinessId } from '../routes/receptionScanRoutes.js';
import { Errors } from '../utils/errors.js';

export interface AccessTokenPayload {
  sub: string;
  userId: string;
  fullName: string;
  role: UserRole;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const cookieToken = (req.cookies as Record<string, string | undefined> | undefined)?.accessToken;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : cookieToken;

  if (!token) {
    return next(Errors.unauthorized('Missing authentication token'));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    req.auth = {
      id: decoded.sub,
      userId: decoded.userId,
      fullName: decoded.fullName,
      role: decoded.role,
    };
    next();
  } catch {
    next(Errors.unauthorized('Invalid or expired session token'));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) return next(Errors.unauthorized());
    if (!roles.includes(req.auth.role)) {
      return next(Errors.forbidden('Insufficient permissions for this action'));
    }
    next();
  };
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function requireAuthOrDesktopKey(req: Request, res: Response, next: NextFunction): void {
  const desktopKey = req.headers['x-reception-key'];
  if (typeof desktopKey === 'string' && desktopKey.length > 0) {
    if (safeEqual(desktopKey, env.RECEPTION_DESKTOP_KEY)) {
      return next();
    }
    return next(Errors.forbidden('Invalid reception desktop key'));
  }

  const businessIdHeader = req.headers['x-business-id'];
  const businessIdQuery = typeof req.query.businessId === 'string' ? req.query.businessId : '';
  const suppliedBizId = (
    typeof businessIdHeader === 'string' && businessIdHeader.trim()
      ? businessIdHeader
      : businessIdQuery
  )
    .trim()
    .toUpperCase();

  if (suppliedBizId) {
    const stored = getStoredBusinessId();
    if (stored && safeEqual(suppliedBizId, stored)) {
      return next();
    }
    return next(Errors.unauthorized('Invalid Business ID for reception agent'));
  }

  return requireAuth(req, res, next);
}
