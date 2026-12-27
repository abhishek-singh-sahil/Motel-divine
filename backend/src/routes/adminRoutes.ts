import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/rooms',
  asyncHandler(async (_req, res) => {
    const rooms = await prisma.room.findMany({
      orderBy: [{ floorNo: 'asc' }, { priority: 'asc' }, { roomNumber: 'asc' }],
    });
    res.json({ rooms });
  }),
);

router.post(
  '/rooms',
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      roomNumber: z.string().trim().min(1),
      floorNo: z.coerce.number().int().min(0).default(1),
      roomType: z.string().trim().default('AC'),
      categoryName: z.string().trim().default('A.C EXECUTIVE ROOM'),
      baseRate: z.coerce.number().min(0).default(2000),
      priority: z.coerce.number().int().default(0),
      description: z.string().default(''),
      status: z.string().default('ACTIVE'),
      onlineStatus: z.string().default('ONLINE'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const room = await prisma.room.create({ data: req.body });
    res.status(201).json({ room });
  }),
);

router.patch(
  '/rooms/:id',
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      roomNumber: z.string().trim().min(1).optional(),
      floorNo: z.coerce.number().int().min(0).max(50).optional(),
      roomType: z.string().trim().min(1).max(32).optional(),
      categoryName: z.string().trim().min(1).max(80).optional(),
      baseRate: z.coerce.number().min(0).max(500000).optional(),
      priority: z.coerce.number().int().min(0).max(1000).optional(),
      description: z.string().max(500).optional(),
      status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']).optional(),
      housekeepingStatus: z.enum(['CLEAN', 'DIRTY']).optional(),
      onlineStatus: z.enum(['ONLINE', 'OFFLINE']).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const room = await prisma.room.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    res.json({ room });
  }),
);

router.post(
  '/rooms/:id/mark-clean',
  asyncHandler(async (req, res) => {
    const room = await prisma.room.update({
      where: { id: String(req.params.id) },
      data: { housekeepingStatus: 'CLEAN' },
    });
    res.json({ room });
  }),
);

router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const settings = await prisma.propertySetting.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });
    res.json({ settings });
  }),
);

router.put(
  '/settings',
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      hotelName: z.string().trim().min(1).max(120).optional(),
      gstin: z.string().trim().max(32).optional(),
      address: z.string().trim().max(500).optional(),
      phone: z.string().trim().max(40).optional(),
      email: z.string().trim().max(120).optional(),
      otaUpdateEnabled: z.boolean().optional(),
      otpManageEnabled: z.boolean().optional(),
      otaInvoiceLock: z.boolean().optional(),
      inventoryNewApproach: z.boolean().optional(),
      smsGateway: z.string().trim().max(60).optional(),
      roomInvoicePerDay: z.coerce.number().int().min(0).max(1000).optional(),
      foodInvoicePerDay: z.coerce.number().int().min(0).max(1000).optional(),
      websiteTitle: z.string().trim().max(160).optional(),
      websiteSeoContent: z.string().max(2000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const settings = await prisma.propertySetting.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...req.body },
      update: req.body,
    });
    res.json({ settings });
  }),
);

router.get(
  '/users',
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        userId: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ users });
  }),
);

router.post(
  '/users',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      userId: z.string().trim().min(2),
      fullName: z.string().trim().min(1),
      password: z.string().min(6),
      email: z.string().optional(),
      phone: z.string().optional(),
      role: z.enum(['ADMIN', 'MANAGER', 'RECEPTION', 'RESTAURANT', 'BAR', 'HOUSEKEEPING']).default('RECEPTION'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { password, ...rest } = req.body as {
      userId: string;
      fullName: string;
      password: string;
      email?: string;
      phone?: string;
      role: 'ADMIN' | 'MANAGER' | 'RECEPTION' | 'RESTAURANT' | 'BAR' | 'HOUSEKEEPING';
    };
    const passwordHash = await argon2.hash(password);
    const user = await prisma.user.create({
      data: { ...rest, passwordHash },
      select: { id: true, userId: true, fullName: true, email: true, role: true, isActive: true },
    });
    res.status(201).json({ user });
  }),
);

export default router;
