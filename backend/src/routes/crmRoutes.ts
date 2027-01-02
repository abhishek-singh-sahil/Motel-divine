import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { generatePortalCode } from '../services/guestPortalService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { todayIsoDate } from '../utils/dates.js';

const router = Router();
router.use(requireAuth);

function normalizePhone10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

// --- Customers & Data Well ---
// Lookup customer & live Previous Balance (Udhar < 0, Advance > 0) by phone number
router.get(
  '/customers/by-phone',
  asyncHandler(async (req, res) => {
    const rawPhone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
    const phone10 = normalizePhone10(rawPhone);
    if (phone10.length < 7) {
      res.json({ found: false, customer: null });
      return;
    }

    const customer = await prisma.customer.findFirst({
      where: {
        OR: [
          { mobileNumber: { endsWith: phone10 } },
          { phoneNumber: { endsWith: phone10 } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (!customer) {
      res.json({ found: false, customer: null });
      return;
    }

    const bal = Number((customer.previousBalance || 0).toFixed(2));
    res.json({
      found: true,
      customer: {
        id: customer.id,
        fullName: customer.fullName,
        mobileNumber: customer.mobileNumber,
        email: customer.email,
        company: customer.company,
        address: customer.address,
        previousBalance: bal,
        udhaarDue: bal < 0 ? Math.abs(bal) : 0,
        advanceCredit: bal > 0 ? bal : 0,
      },
    });
  }),
);

router.get(
  '/customers',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const source = typeof req.query.source === 'string' ? req.query.source.trim() : '';
    const segment = typeof req.query.segment === 'string' ? req.query.segment.trim() : '';

    const where: Record<string, unknown> = {};
    if (source) where.source = source;
    if (segment) where.segments = { has: segment };
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { mobileNumber: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { company: { contains: search, mode: 'insensitive' } },
      ];
    }

    const customers = await prisma.customer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ customers });
  }),
);

router.post(
  '/customers',
  validate({
    body: z.object({
      fullName: z.string().trim().min(1),
      company: z.string().default(''),
      mobileNumber: z.string().default(''),
      phoneNumber: z.string().default(''),
      email: z.string().default(''),
      dob: z.string().default(''),
      fatherHusbandName: z.string().default(''),
      gender: z.string().default('MALE'),
      maritalStatus: z.string().default('NA'),
      occupation: z.string().default('NA'),
      nationality: z.string().default('Indian'),
      idType: z.string().default('ADHAAR CARD'),
      idNo: z.string().default(''),
      state: z.string().default(''),
      address: z.string().default(''),
      gstinNo: z.string().default(''),
      source: z.string().default('SELF'),
      customerType: z.string().default('NORMAL'),
      segments: z.array(z.string().max(64)).max(30).default([]),
      previousBalance: z.coerce.number().default(0),
      idFrontUrl: z
        .string()
        .max(1000)
        .refine((v) => !v || /^https?:\/\//i.test(v), 'Must be a valid http(s) URL')
        .default(''),
      idBackUrl: z
        .string()
        .max(1000)
        .refine((v) => !v || /^https?:\/\//i.test(v), 'Must be a valid http(s) URL')
        .default(''),
      facePhotoUrl: z
        .string()
        .max(1000)
        .refine((v) => !v || /^https?:\/\//i.test(v), 'Must be a valid http(s) URL')
        .default(''),
    }),
  }),
  asyncHandler(async (req, res) => {
    const customer = await prisma.customer.create({
      data: { ...req.body, portalCode: generatePortalCode() },
    });
    res.status(201).json({ customer });
  }),
);

router.patch(
  '/customers/:id/balance',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      previousBalance: z.coerce.number(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { previousBalance } = req.body as { previousBalance: number };
    const rounded = Number(previousBalance.toFixed(2));
    const customer = await prisma.customer.update({
      where: { id: String(req.params.id) },
      data: { previousBalance: rounded },
    });
    res.json({ customer });
  }),
);

// --- Complete Data Analytics (/fetch-complete-data.action equivalent) ---
router.get(
  '/complete-data',
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : todayIsoDate();

    const [externalOrders, checkedInBookings, upcomingBookings, hallBookings, restaurantOrders, leads] =
      await Promise.all([
        prisma.externalFoodOrder.findMany({ where: { orderDate: date }, orderBy: { createdAt: 'desc' } }),
        prisma.booking.findMany({
          where: { status: 'CHECKED_IN' },
          include: { rooms: { include: { room: true } } },
        }),
        prisma.booking.findMany({
          where: { status: 'BOOKED', checkInDate: { gte: date } },
          include: { rooms: { include: { room: true } } },
          orderBy: { checkInDate: 'asc' },
          take: 50,
        }),
        prisma.hallBooking.findMany({
          where: { functionDate: date, status: { not: 'CANCELLED' } },
          include: { hall: true },
        }),
        prisma.restaurantOrder.findMany({ where: { orderDate: date } }),
        prisma.whatsAppLead.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
      ]);

    const externalFoodSales = externalOrders.reduce((s, o) => s + o.billValue, 0);
    const restaurantSales = restaurantOrders.reduce((s, o) => s + o.totalAmount, 0);
    const roomRentTotal = checkedInBookings.reduce((s, b) => s + b.totalRoomAmount, 0);
    const roomsOccupiedCount = new Set(
      checkedInBookings.flatMap((b) => b.rooms.map((r) => r.roomId)),
    ).size;

    res.json({
      date,
      kpis: {
        externalFoodSales,
        restaurantSales,
        totalFoodSales: externalFoodSales + restaurantSales,
        roomsOccupiedCount,
        roomRentTotal,
        arr: roomsOccupiedCount > 0 ? Math.round(roomRentTotal / roomsOccupiedCount) : 0,
        totalDailyRevenue: externalFoodSales + restaurantSales + roomRentTotal,
      },
      externalOrders,
      checkedInBookings,
      upcomingBookings,
      hallBookings,
      leads,
    });
  }),
);

// --- Marketing Campaigns ---
router.get(
  '/marketing',
  asyncHandler(async (_req, res) => {
    const campaigns = await prisma.marketingCampaign.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ campaigns });
  }),
);

router.post(
  '/marketing',
  validate({
    body: z.object({
      mobileNumber: z.string().min(1),
      customerType: z.string().default('whatsapp'),
      fullName: z.string().default(''),
      email: z.string().default(''),
      categoryType: z.string().default('r_f'),
      notes: z.string().default(''),
      roomTypeOffer: z.string().default('AC_EP'),
      roomRateLabel: z.string().default(''),
      roomRateOffer: z.coerce.number().min(0).default(0),
    }),
  }),
  asyncHandler(async (req, res) => {
    const campaign = await prisma.marketingCampaign.create({ data: req.body });
    res.status(201).json({ campaign });
  }),
);

// --- Today's Tasks / Remarks ---
router.get(
  '/tasks',
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const [forDate, pending] = await Promise.all([
      date ? prisma.taskRemark.findMany({ where: { taskDate: date }, orderBy: { createdAt: 'desc' } }) : [],
      prisma.taskRemark.findMany({
        where: { status: 'Pending' },
        orderBy: { taskDate: 'desc' },
        take: 200,
      }),
    ]);
    res.json({ forDate, pending });
  }),
);

router.post(
  '/tasks',
  validate({
    body: z.object({
      taskDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      detail: z.string().min(1),
      status: z.string().default('Pending'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const task = await prisma.taskRemark.create({ data: req.body });
    res.status(201).json({ task });
  }),
);

router.patch(
  '/tasks/:id',
  asyncHandler(async (req, res) => {
    const { status } = (req.body ?? {}) as { status?: string };
    const task = await prisma.taskRemark.update({
      where: { id: String(req.params.id) },
      data: { status: status || 'Done' },
    });
    res.json({ task });
  }),
);

// --- Complaints, Telephone Directory, Misc ---
router.get(
  '/complaints',
  asyncHandler(async (_req, res) => {
    const items = await prisma.complaint.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ items });
  }),
);

router.post(
  '/complaints',
  validate({
    body: z.object({
      date: z.string().default(todayIsoDate()),
      time: z.string().default('12:00 PM'),
      type: z.string().default('Room'),
      description: z.string().min(1),
      status: z.string().default('Open'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const item = await prisma.complaint.create({ data: req.body });
    res.status(201).json({ item });
  }),
);

router.get(
  '/tel-directory',
  asyncHandler(async (_req, res) => {
    const items = await prisma.telephoneEntry.findMany({ orderBy: { name: 'asc' } });
    res.json({ items });
  }),
);

router.post(
  '/tel-directory',
  validate({
    body: z.object({
      name: z.string().min(1),
      phoneNumber: z.string().min(1),
      category: z.string().default('General'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const item = await prisma.telephoneEntry.create({ data: req.body });
    res.status(201).json({ item });
  }),
);

router.get(
  '/misc',
  asyncHandler(async (_req, res) => {
    const items = await prisma.miscEntry.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ items });
  }),
);

router.post(
  '/misc',
  validate({
    body: z.object({
      entryDate: z.string().default(todayIsoDate()),
      amount: z.coerce.number().min(0).default(0),
      description: z.string().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const item = await prisma.miscEntry.create({ data: req.body });
    res.status(201).json({ item });
  }),
);

export default router;
