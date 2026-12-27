import crypto from 'node:crypto';
import { Router } from 'express';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';

const router = Router();

const loginSchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required'),
  password: z.string().min(1, 'Password is required'),
});

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueTokens(user: { id: string; userId: string; fullName: string; role: string }) {
  const accessToken = jwt.sign(
    { sub: user.id, userId: user.userId, fullName: user.fullName, role: user.role },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
  );
  const refreshToken = jwt.sign(
    { sub: user.id, jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
  );
  return { accessToken, refreshToken };
}

router.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { userId, password } = req.body as z.infer<typeof loginSchema>;
    const user = await prisma.user.findUnique({ where: { userId } });
    if (!user || !user.isActive) {
      throw Errors.unauthorized('Invalid User ID or password');
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) {
      throw Errors.unauthorized('Invalid User ID or password');
    }

    const { accessToken, refreshToken } = issueTokens(user);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Prune expired refresh sessions automatically so DB stays clean
    await prisma.refreshSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });

    await prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt,
      },
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: env.COOKIE_SAME_SITE,
      secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken,
      user: {
        id: user.id,
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    });
  }),
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const token = (req.cookies as Record<string, string | undefined> | undefined)?.refreshToken;
    if (!token) throw Errors.unauthorized('Refresh token missing');

    let decoded: { sub: string };
    try {
      decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as { sub: string };
    } catch {
      throw Errors.unauthorized('Invalid refresh token');
    }

    const tokenHash = hashToken(token);
    const session = await prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      throw Errors.unauthorized('Session expired');
    }

    // Rotate refresh token
    await prisma.refreshSession.delete({ where: { id: session.id } });
    const { accessToken, refreshToken } = issueTokens(session.user);
    await prisma.refreshSession.create({
      data: {
        userId: session.user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: env.COOKIE_SAME_SITE,
      secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken,
      user: {
        id: session.user.id,
        userId: session.user.userId,
        fullName: session.user.fullName,
        email: session.user.email,
        role: session.user.role,
      },
    });
  }),
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = (req.cookies as Record<string, string | undefined> | undefined)?.refreshToken;
    if (token) {
      await prisma.refreshSession.deleteMany({ where: { tokenHash: hashToken(token) } });
    }
    res.clearCookie('refreshToken');
    res.json({ ok: true });
  }),
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.id },
      select: { id: true, userId: true, fullName: true, email: true, role: true },
    });
    if (!user) throw Errors.unauthorized();
    res.json({ user });
  }),
);

export default router;
