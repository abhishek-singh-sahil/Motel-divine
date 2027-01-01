import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import {
  DEFAULT_BOOKING_WA_MESSAGE,
  DEFAULT_CHECKIN_WA_MESSAGE,
  sendTestAutoWhatsApp,
} from '../services/autoWhatsAppService.js';
import {
  triggerResAvenueInventorySync,
  triggerResAvenueRateSync,
} from '../services/resavenueService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysIso, todayIsoDate } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

// --- DB-Driven Room Categories & ResAvenue RoomTypeCode Mapping ---
router.get(
  '/room-categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.roomCategory.findMany({ orderBy: { code: 'asc' } });
    res.json({ categories });
  }),
);

router.post(
  '/room-categories',
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      code: z.string().trim().min(1).max(24),
      name: z.string().trim().min(1).max(80),
      resavenueRoomTypeCode: z.string().trim().max(32).default(''),
      resavenueRoomName: z.string().trim().max(80).default(''),
      defaultRate: z.coerce.number().min(0).max(500000).default(2000),
      maxOccupancy: z.coerce.number().int().min(1).max(20).default(2),
      description: z.string().max(300).default(''),
      isActive: z.boolean().default(true),
    }),
  }),
  asyncHandler(async (req, res) => {
    const data = { ...req.body, code: String(req.body.code).toUpperCase() };
    const category = await prisma.roomCategory.create({ data });
    triggerResAvenueInventorySync({
      trigger: 'CATEGORY_CREATED',
      startDate: todayIsoDate(),
      endDate: addDaysIso(todayIsoDate(), 14),
      categoryCodes: [category.code],
    });
    res.status(201).json({ category });
  }),
);

router.patch(
  '/room-categories/:id',
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      code: z.string().trim().min(1).max(24).optional(),
      name: z.string().trim().min(1).max(80).optional(),
      resavenueRoomTypeCode: z.string().trim().max(32).optional(),
      resavenueRoomName: z.string().trim().max(80).optional(),
      defaultRate: z.coerce.number().min(0).max(500000).optional(),
      maxOccupancy: z.coerce.number().int().min(1).max(20).optional(),
      description: z.string().max(300).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const data = { ...req.body };
    if (typeof data.code === 'string') data.code = data.code.toUpperCase();
    const category = await prisma.roomCategory.update({
      where: { id: String(req.params.id) },
      data,
    });
    triggerResAvenueInventorySync({
      trigger: 'CATEGORY_UPDATED',
      startDate: todayIsoDate(),
      endDate: addDaysIso(todayIsoDate(), 14),
      categoryCodes: [category.code],
    });
    if (data.defaultRate !== undefined) {
      triggerResAvenueRateSync({
        trigger: 'CATEGORY_RATE_UPDATED',
        startDate: todayIsoDate(),
        endDate: addDaysIso(todayIsoDate(), 30),
        categoryCode: category.code,
        rateOverride: category.defaultRate,
      });
    }
    res.json({ category });
  }),
);

router.delete(
  '/room-categories/:id',
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    const cat = await prisma.roomCategory.findUnique({ where: { id: String(req.params.id) } });
    if (!cat) throw Errors.notFound('Room category not found');
    const usedCount = await prisma.room.count({ where: { roomType: cat.code } });
    if (usedCount > 0) {
      throw Errors.conflict(`Cannot delete: ${usedCount} room(s) still use category ${cat.code}.`);
    }
    await prisma.roomCategory.delete({ where: { id: cat.id } });
    res.json({ ok: true });
  }),
);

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
    emitHotelEvent('rooms:updated', { roomId: room.id });
    triggerResAvenueInventorySync({
      trigger: 'ROOM_CREATED',
      startDate: todayIsoDate(),
      endDate: addDaysIso(todayIsoDate(), 30),
      categoryCodes: [room.roomType],
    });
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
    const existing = await prisma.room.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw Errors.notFound('Room not found');
    const room = await prisma.room.update({
      where: { id: existing.id },
      data: req.body,
    });
    emitHotelEvent('rooms:updated', { roomId: room.id });
    triggerResAvenueInventorySync({
      trigger: 'ROOM_UPDATED',
      startDate: todayIsoDate(),
      endDate: addDaysIso(todayIsoDate(), 30),
      categoryCodes: Array.from(new Set([existing.roomType, room.roomType])),
    });
    if (req.body.baseRate !== undefined && Number(req.body.baseRate) !== existing.baseRate) {
      triggerResAvenueRateSync({
        trigger: 'ROOM_RATE_UPDATED',
        startDate: todayIsoDate(),
        endDate: addDaysIso(todayIsoDate(), 30),
        categoryCode: room.roomType,
        rateOverride: room.baseRate,
      });
    }
    res.json({ room });
  }),
);

router.delete(
  '/rooms/:id',
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.room.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw Errors.notFound('Room not found');
    const bookingCount = await prisma.bookingRoom.count({ where: { roomId: existing.id } });
    if (bookingCount > 0) {
      // Soft-archive so historical invoices/folios stay intact, and pull room off ResAvenue immediately!
      const room = await prisma.room.update({
        where: { id: existing.id },
        data: { status: 'INACTIVE', onlineStatus: 'OFFLINE' },
      });
      emitHotelEvent('rooms:updated', { roomId: room.id });
      triggerResAvenueInventorySync({
        trigger: 'ROOM_ARCHIVED',
        startDate: todayIsoDate(),
        endDate: addDaysIso(todayIsoDate(), 30),
        categoryCodes: [existing.roomType],
      });
      res.json({ ok: true, archived: true, room });
      return;
    }
    await prisma.room.delete({ where: { id: existing.id } });
    emitHotelEvent('rooms:updated', { roomId: existing.id });
    triggerResAvenueInventorySync({
      trigger: 'ROOM_DELETED',
      startDate: todayIsoDate(),
      endDate: addDaysIso(todayIsoDate(), 30),
      categoryCodes: [existing.roomType],
    });
    res.json({ ok: true, archived: false });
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
  '/auto-whatsapp',
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (_req, res) => {
    const cfg = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });
    const parseArr = (raw: string): string[] => {
      try {
        const v = JSON.parse(raw || '[]');
        return Array.isArray(v) ? v.map((x) => String(x ?? '')) : [];
      } catch {
        return [];
      }
    };
    res.json({
      settings: {
        provider: cfg.provider,
        enabled: cfg.enabled,
        businessName: cfg.businessName,
        hotelImageUrl: cfg.autoReplyImageUrl || '/motel-divine-exterior.webp',
        usingCustomHotelImage: Boolean(cfg.autoReplyImageUrl?.trim()),
        dotpeConfigured: Boolean(cfg.dotpeApiKey?.trim() && (cfg.dotpeWabaNumber || cfg.businessPhone)),
        autoBookingWaEnabled: cfg.autoBookingWaEnabled,
        autoCheckinWaEnabled: cfg.autoCheckinWaEnabled,
        autoPrebookedCheckinWaEnabled: cfg.autoPrebookedCheckinWaEnabled,
        autoBookingWaMessage: cfg.autoBookingWaMessage || DEFAULT_BOOKING_WA_MESSAGE,
        autoCheckinWaMessage: cfg.autoCheckinWaMessage || DEFAULT_CHECKIN_WA_MESSAGE,
        autoBookingWaTemplateName: cfg.autoBookingWaTemplateName,
        autoBookingWaTemplateLang: cfg.autoBookingWaTemplateLang || 'en',
        autoBookingWaTemplateHeader: cfg.autoBookingWaTemplateHeader,
        autoBookingWaTemplateParams: parseArr(cfg.autoBookingWaTemplateParams),
        autoCheckinWaTemplateName: cfg.autoCheckinWaTemplateName,
        autoCheckinWaTemplateLang: cfg.autoCheckinWaTemplateLang || 'en',
        autoCheckinWaTemplateHeader: cfg.autoCheckinWaTemplateHeader,
        autoCheckinWaTemplateParams: parseArr(cfg.autoCheckinWaTemplateParams),
        lastBookingWaStatus: cfg.lastBookingWaStatus,
        lastBookingWaError: cfg.lastBookingWaError,
        lastBookingWaAt: cfg.lastBookingWaAt,
      },
    });
  }),
);

router.put(
  '/auto-whatsapp',
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      autoBookingWaEnabled: z.boolean().optional(),
      autoCheckinWaEnabled: z.boolean().optional(),
      autoPrebookedCheckinWaEnabled: z.boolean().optional(),
      autoBookingWaMessage: z.string().trim().min(1).max(1000).optional(),
      autoCheckinWaMessage: z.string().trim().min(1).max(1000).optional(),
      autoBookingWaTemplateName: z.string().trim().max(120).optional(),
      autoBookingWaTemplateLang: z.string().trim().max(16).optional(),
      autoBookingWaTemplateHeader: z.string().trim().max(500).optional(),
      autoBookingWaTemplateParams: z.array(z.string().max(500)).max(12).optional(),
      autoCheckinWaTemplateName: z.string().trim().max(120).optional(),
      autoCheckinWaTemplateLang: z.string().trim().max(16).optional(),
      autoCheckinWaTemplateHeader: z.string().trim().max(500).optional(),
      autoCheckinWaTemplateParams: z.array(z.string().max(500)).max(12).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const b = req.body as {
      autoBookingWaEnabled?: boolean;
      autoCheckinWaEnabled?: boolean;
      autoPrebookedCheckinWaEnabled?: boolean;
      autoBookingWaMessage?: string;
      autoCheckinWaMessage?: string;
      autoBookingWaTemplateName?: string;
      autoBookingWaTemplateLang?: string;
      autoBookingWaTemplateHeader?: string;
      autoBookingWaTemplateParams?: string[];
      autoCheckinWaTemplateName?: string;
      autoCheckinWaTemplateLang?: string;
      autoCheckinWaTemplateHeader?: string;
      autoCheckinWaTemplateParams?: string[];
    };
    const update: Record<string, unknown> = {};
    if (b.autoBookingWaEnabled !== undefined) update.autoBookingWaEnabled = b.autoBookingWaEnabled;
    if (b.autoCheckinWaEnabled !== undefined) update.autoCheckinWaEnabled = b.autoCheckinWaEnabled;
    if (b.autoPrebookedCheckinWaEnabled !== undefined) {
      update.autoPrebookedCheckinWaEnabled = b.autoPrebookedCheckinWaEnabled;
    }
    if (b.autoBookingWaMessage !== undefined) update.autoBookingWaMessage = b.autoBookingWaMessage;
    if (b.autoCheckinWaMessage !== undefined) update.autoCheckinWaMessage = b.autoCheckinWaMessage;
    if (b.autoBookingWaTemplateName !== undefined) {
      update.autoBookingWaTemplateName = b.autoBookingWaTemplateName;
    }
    if (b.autoBookingWaTemplateLang !== undefined) {
      update.autoBookingWaTemplateLang = b.autoBookingWaTemplateLang || 'en';
    }
    if (b.autoBookingWaTemplateHeader !== undefined) {
      update.autoBookingWaTemplateHeader = b.autoBookingWaTemplateHeader;
    }
    if (b.autoBookingWaTemplateParams !== undefined) {
      update.autoBookingWaTemplateParams = JSON.stringify(b.autoBookingWaTemplateParams);
    }
    if (b.autoCheckinWaTemplateName !== undefined) {
      update.autoCheckinWaTemplateName = b.autoCheckinWaTemplateName;
    }
    if (b.autoCheckinWaTemplateLang !== undefined) {
      update.autoCheckinWaTemplateLang = b.autoCheckinWaTemplateLang || 'en';
    }
    if (b.autoCheckinWaTemplateHeader !== undefined) {
      update.autoCheckinWaTemplateHeader = b.autoCheckinWaTemplateHeader;
    }
    if (b.autoCheckinWaTemplateParams !== undefined) {
      update.autoCheckinWaTemplateParams = JSON.stringify(b.autoCheckinWaTemplateParams);
    }

    const updated = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...update },
      update,
    });
    res.json({ ok: true, updatedAt: updated.updatedAt });
  }),
);

router.post(
  '/auto-whatsapp/test',
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      kind: z.enum(['BOOKING', 'CHECKIN']),
      phone: z.string().trim().min(10).max(20),
      guestName: z.string().trim().max(80).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const body = req.body as { kind: 'BOOKING' | 'CHECKIN'; phone: string; guestName?: string };
    const result = await sendTestAutoWhatsApp(body);
    res.json(result);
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
