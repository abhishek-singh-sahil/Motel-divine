import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { todayIsoDate } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

// --- Kitchen / Meal Menu ---
router.get(
  '/meals',
  asyncHandler(async (_req, res) => {
    const items = await prisma.mealItem.findMany({ orderBy: [{ header: 'asc' }, { name: 'asc' }] });
    res.json({ items });
  }),
);

router.post(
  '/meals',
  validate({
    body: z.object({
      header: z.string().trim().min(1),
      name: z.string().trim().min(1),
      description: z.string().trim().default(''),
      cost: z.coerce.number().min(0),
      status: z.string().default('ACTIVE'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const item = await prisma.mealItem.create({ data: req.body });
    emitHotelEvent('meals:updated', { mealId: item.id });
    res.status(201).json({ item });
  }),
);

router.patch(
  '/meals/:id',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      header: z.string().trim().min(1).max(80).optional(),
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().max(300).optional(),
      cost: z.coerce.number().min(0).max(500000).optional(),
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.mealItem.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound('Menu item not found');
    const item = await prisma.mealItem.update({
      where: { id },
      data: req.body,
    });
    emitHotelEvent('meals:updated', { mealId: item.id });
    res.json({ item });
  }),
);

router.delete(
  '/meals/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.mealItem.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound('Menu item not found');
    await prisma.mealItem.delete({ where: { id } });
    emitHotelEvent('meals:updated', { mealId: id, deleted: true });
    res.json({ ok: true });
  }),
);

// --- Restaurant Tables & Orders ---
router.get(
  '/restaurant/tables',
  asyncHandler(async (_req, res) => {
    const tables = await prisma.restaurantTable.findMany({
      include: {
        orders: {
          where: { status: { in: ['OPEN', 'KOT_SENT'] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
    });
    res.json({ tables });
  }),
);

router.post(
  '/restaurant/orders',
  validate({
    body: z.object({
      tableId: z.string().min(1),
      partnerHotel: z.string().default('NA'),
      customerName: z.string().default('Guest'),
      customerMobile: z.string().default(''),
      items: z
        .array(
          z.object({
            name: z.string().max(120),
            qty: z.coerce.number().int().min(1).max(500),
            price: z.coerce.number().min(0).max(500000),
          }),
        )
        .max(100),
      status: z.enum(['OPEN', 'KOT_SENT', 'BILLED', 'UNPAID']).default('KOT_SENT'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const data = req.body as {
      tableId: string;
      partnerHotel: string;
      customerName: string;
      customerMobile: string;
      items: { name: string; qty: number; price: number }[];
      status: 'OPEN' | 'KOT_SENT' | 'BILLED' | 'UNPAID';
    };

    const subtotal = data.items.reduce((sum, i) => sum + i.qty * i.price, 0);
    const cgst = subtotal * 0.025;
    const sgst = subtotal * 0.025;
    const totalAmount = subtotal + cgst + sgst;

    const order = await prisma.restaurantOrder.create({
      data: {
        tableId: data.tableId,
        partnerHotel: data.partnerHotel,
        customerName: data.customerName,
        customerMobile: data.customerMobile,
        items: data.items,
        subtotal,
        cgst,
        sgst,
        totalAmount,
        status: data.status,
        isUnpaid: data.status === 'UNPAID',
        orderDate: todayIsoDate(),
      },
    });

    res.status(201).json({ order });
  }),
);

router.patch(
  '/restaurant/orders/:id/settle',
  validate({ body: z.object({ unpaid: z.boolean().optional() }) }),
  asyncHandler(async (req, res) => {
    const { unpaid } = req.body as { unpaid?: boolean };
    const order = await prisma.restaurantOrder.update({
      where: { id: String(req.params.id) },
      data: { status: unpaid ? 'UNPAID' : 'BILLED', isUnpaid: Boolean(unpaid) },
    });
    res.json({ order });
  }),
);

// --- External Food Orders (Zomato / Swiggy / DotPe) ---
router.get(
  '/external-orders',
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const orders = await prisma.externalFoodOrder.findMany({
      where: date ? { orderDate: date } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ orders });
  }),
);

router.post(
  '/external-orders',
  validate({
    body: z.object({
      platform: z.string().default('ZOMATO'),
      externalOrderId: z.string().min(1),
      customerName: z.string().default('Guest'),
      customerMobile: z.string().default(''),
      customerAddress: z.string().default(''),
      itemsSummary: z.string().default(''),
      subtotal: z.coerce.number().min(0).default(0),
      discount: z.coerce.number().min(0).default(0),
      sgst: z.coerce.number().min(0).default(0),
      cgst: z.coerce.number().min(0).default(0),
      billValue: z.coerce.number().min(0).default(0),
      status: z.string().default('NEW'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      platform: string;
      externalOrderId: string;
      customerName: string;
      customerMobile: string;
      customerAddress: string;
      itemsSummary: string;
      subtotal: number;
      discount: number;
      sgst: number;
      cgst: number;
      billValue: number;
      status: string;
    };
    const order = await prisma.externalFoodOrder.upsert({
      where: { externalOrderId: body.externalOrderId },
      create: { ...body, orderDate: todayIsoDate() },
      update: { ...body },
    });
    emitHotelEvent('food:order', order);
    res.status(201).json({ order });
  }),
);

// --- Bar POS & Stock ---
router.get(
  '/bar/brands',
  asyncHandler(async (_req, res) => {
    const brands = await prisma.barBrand.findMany({
      orderBy: [{ header: 'asc' }, { brandName: 'asc' }],
    });
    res.json({ brands });
  }),
);

router.post(
  '/bar/brands',
  validate({
    body: z.object({
      header: z.string().min(1),
      brandName: z.string().min(1),
      unitSizeMl: z.coerce.number().int().default(30),
      rate: z.coerce.number().min(0),
      storeStock: z.coerce.number().int().min(0).default(0),
      counterStock: z.coerce.number().int().min(0).default(0),
    }),
  }),
  asyncHandler(async (req, res) => {
    const brand = await prisma.barBrand.create({ data: req.body });
    res.status(201).json({ brand });
  }),
);

router.post(
  '/bar/brands/:id/issue-stock',
  validate({ body: z.object({ quantity: z.coerce.number().int().positive() }) }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { quantity } = req.body as { quantity: number };
    const brand = await prisma.barBrand.findUnique({ where: { id } });
    if (!brand) throw Errors.notFound('Brand not found');
    if (brand.storeStock < quantity) throw Errors.badRequest('Insufficient store stock');

    const updated = await prisma.barBrand.update({
      where: { id },
      data: {
        storeStock: brand.storeStock - quantity,
        counterStock: brand.counterStock + quantity,
      },
    });
    res.json({ brand: updated });
  }),
);

router.get(
  '/bar/orders',
  asyncHandler(async (_req, res) => {
    const orders = await prisma.barOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ orders });
  }),
);

router.post(
  '/bar/orders',
  validate({
    body: z.object({
      saleMode: z.enum(['TABLE', 'ROOM', 'RESTAURANT', 'HALL_PARTY', 'COMPLIMENTARY']),
      reference: z.string().min(1),
      items: z
        .array(
          z.object({
            brandId: z.string().max(64).optional(),
            name: z.string().max(120),
            qty: z.coerce.number().int().min(1).max(500),
            rate: z.coerce.number().min(0).max(500000),
          }),
        )
        .max(100),
      discount: z.coerce.number().min(0).default(0),
      markUnpaid: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const data = req.body as {
      saleMode: 'TABLE' | 'ROOM' | 'RESTAURANT' | 'HALL_PARTY' | 'COMPLIMENTARY';
      reference: string;
      items: { brandId?: string; name: string; qty: number; rate: number }[];
      discount: number;
      markUnpaid: boolean;
    };

    const subtotal = data.items.reduce((s, i) => s + i.qty * i.rate, 0);
    const totalAmount = data.saleMode === 'COMPLIMENTARY' ? 0 : Math.max(0, subtotal - data.discount);

    const order = await prisma.$transaction(async (tx) => {
      for (const item of data.items) {
        if (item.brandId) {
          await tx.barBrand.updateMany({
            where: { id: item.brandId, counterStock: { gte: item.qty } },
            data: { counterStock: { decrement: item.qty } },
          });
        }
      }
      return tx.barOrder.create({
        data: {
          saleMode: data.saleMode,
          reference: data.reference,
          items: data.items,
          subtotal,
          discount: data.discount,
          totalAmount,
          status: data.markUnpaid ? 'UNPAID' : 'FINISHED',
          isUnpaid: data.markUnpaid,
          orderDate: todayIsoDate(),
        },
      });
    });

    res.status(201).json({ order });
  }),
);

export default router;
