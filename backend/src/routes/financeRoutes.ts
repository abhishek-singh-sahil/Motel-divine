import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { computeDailyFlow, getIstDateString } from '../services/dailyFlowService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { todayIsoDate } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/invoices',
  asyncHandler(async (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    const invoices = await prisma.invoice.findMany({
      where: type ? { invoiceType: type } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ invoices });
  }),
);

router.post(
  '/invoices',
  validate({
    body: z.object({
      invoiceType: z.enum(['ROOM', 'FOOD', 'HALL', 'MISC']).default('ROOM'),
      customerName: z.string().min(1),
      customerGstin: z.string().default(''),
      address: z.string().default(''),
      subtotal: z.coerce.number().min(0),
      gstPercent: z.coerce.number().min(0).max(28).default(5),
      gstInclusive: z.boolean().default(true),
      discount: z.coerce.number().min(0).default(0),
      paidAmount: z.coerce.number().min(0).default(0),
      isUnpaid: z.boolean().default(false),
      isUdhaar: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const b = req.body as {
      invoiceType: 'ROOM' | 'FOOD' | 'HALL' | 'MISC';
      customerName: string;
      customerGstin: string;
      address: string;
      subtotal: number;
      gstPercent: number;
      gstInclusive: boolean;
      discount: number;
      paidAmount: number;
      isUnpaid: boolean;
      isUdhaar: boolean;
    };
    const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    const net = round2(Math.max(0, b.subtotal - b.discount));
    // MISC invoices never carry GST; Room/Food are GST-inclusive by default
    const effectiveRate = b.invoiceType === 'MISC' ? 0 : b.gstPercent;
    let invSubtotal = net;
    let cgst = 0;
    let sgst = 0;
    let grandTotal = net;
    if (effectiveRate > 0) {
      if (b.gstInclusive) {
        invSubtotal = round2(net / (1 + effectiveRate / 100));
        const totalGst = round2(net - invSubtotal);
        cgst = round2(totalGst / 2);
        sgst = round2(totalGst - cgst);
        grandTotal = net;
      } else {
        const totalGst = round2((net * effectiveRate) / 100);
        cgst = round2(totalGst / 2);
        sgst = round2(totalGst - cgst);
        grandTotal = round2(net + totalGst);
      }
    }
    const invoiceNumber = `INV-${b.invoiceType}-${Date.now().toString().slice(-6)}`;

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: b.invoiceType,
        customerName: b.customerName,
        customerGstin: b.customerGstin,
        address: b.address,
        subtotal: invSubtotal,
        cgst,
        sgst,
        discount: b.discount,
        grandTotal,
        paidAmount: b.paidAmount,
        isUnpaid: b.isUnpaid || b.paidAmount < grandTotal - 0.01,
        isUdhaar: b.isUdhaar,
        issuedDate: todayIsoDate(),
      },
    });
    res.status(201).json({ invoice });
  }),
);

router.get(
  '/unpaid-udhaar',
  asyncHandler(async (_req, res) => {
    const [invoices, restaurantUnpaid, barUnpaid, hallUnpaid] = await Promise.all([
      prisma.invoice.findMany({
        where: { OR: [{ isUnpaid: true }, { isUdhaar: true }] },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.restaurantOrder.findMany({ where: { isUnpaid: true }, include: { table: true } }),
      prisma.barOrder.findMany({ where: { isUnpaid: true } }),
      prisma.hallBooking.findMany({
        where: { OR: [{ isUnpaid: true }, { isUdhaar: true }] },
        include: { hall: true },
      }),
    ]);
    res.json({ invoices, restaurantUnpaid, barUnpaid, hallUnpaid });
  }),
);

router.get(
  '/advance-money',
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : todayIsoDate();
    const entries = await prisma.advanceMoneyEntry.findMany({
      where: { entryDate: date },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ date, entries });
  }),
);

router.post(
  '/advance-money',
  validate({
    body: z.object({
      entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      entryTime: z.string().default('12:00 PM'),
      amount: z.coerce.number().positive(),
      description: z.string().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      entryDate: string;
      entryTime: string;
      amount: number;
      description: string;
    };
    const closedDay = await prisma.dailyClosing.findUnique({
      where: { date: body.entryDate },
      select: { isClosed: true },
    });
    if (closedDay?.isClosed) {
      throw Errors.forbidden('This accounting day is already closed and locked.');
    }
    const entry = await prisma.advanceMoneyEntry.create({ data: body });
    emitHotelEvent('finance:updated', { date: entry.entryDate });
    res.status(201).json({ entry });
  }),
);

router.delete(
  '/advance-money/:id',
  asyncHandler(async () => {
    throw Errors.forbidden(
      'Logged advance money entries are immutable for accounting integrity and cannot be deleted.',
    );
  }),
);

router.get(
  '/expenses',
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : getIstDateString();
    const [expenses, flow] = await Promise.all([
      prisma.dailyExpense.findMany({
        where: { expenseDate: date },
        orderBy: { createdAt: 'desc' },
      }),
      computeDailyFlow(date),
    ]);
    res.json({
      date,
      isClosed: flow.isClosed,
      expenses,
      totalExpense: flow.summary.totalExpense,
      availableCashAtCounter: flow.summary.totalAtCounter,
    });
  }),
);

router.post(
  '/expenses',
  validate({
    body: z.object({
      expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      department: z.string().default('HOTEL'),
      category: z.string().default('General'),
      amount: z.coerce.number().positive(),
      description: z.string().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      expenseDate: string;
      department: string;
      category: string;
      amount: number;
      description: string;
    };
    const closedDay = await prisma.dailyClosing.findUnique({
      where: { date: body.expenseDate },
      select: { isClosed: true },
    });
    if (closedDay?.isClosed) {
      throw Errors.forbidden('This accounting day is already closed and locked.');
    }
    const expense = await prisma.dailyExpense.create({ data: body });
    emitHotelEvent('finance:updated', { date: expense.expenseDate });
    res.status(201).json({ expense });
  }),
);

router.patch(
  '/expenses/:id',
  asyncHandler(async () => {
    throw Errors.forbidden(
      'Logged expense entries are immutable for accounting integrity and cannot be edited.',
    );
  }),
);

router.delete(
  '/expenses/:id',
  asyncHandler(async () => {
    throw Errors.forbidden(
      'Logged expense entries are immutable for accounting integrity and cannot be deleted.',
    );
  }),
);

// --- Real-Time Daily Flow & 00:00 AM IST Automatic Closing ---
router.get(
  '/daily-flow',
  asyncHandler(async (req, res) => {
    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : getIstDateString();
    const flow = await computeDailyFlow(date);
    res.json(flow);
  }),
);

router.post(
  '/daily-flow/close',
  asyncHandler(async () => {
    throw Errors.forbidden(
      'Daily closing runs automatically at 00:00 AM IST and cannot be manually triggered or overwritten.',
    );
  }),
);

router.put(
  '/daily-flow/opening',
  asyncHandler(async () => {
    throw Errors.forbidden(
      'Opening balance is carried forward automatically from the previous day closing and cannot be manually edited.',
    );
  }),
);

router.get(
  '/reports/summary',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : todayIsoDate();
    const to = typeof req.query.to === 'string' ? req.query.to : todayIsoDate();

    const [invoices, restaurantOrders, barOrders, externalOrders, expenses] = await Promise.all([
      prisma.invoice.findMany({
        where: { issuedDate: { gte: from, lte: to } },
        orderBy: { issuedDate: 'desc' },
      }),
      prisma.restaurantOrder.findMany({
        where: { orderDate: { gte: from, lte: to } },
      }),
      prisma.barOrder.findMany({
        where: { orderDate: { gte: from, lte: to } },
      }),
      prisma.externalFoodOrder.findMany({
        where: { orderDate: { gte: from, lte: to } },
      }),
      prisma.dailyExpense.findMany({
        where: { expenseDate: { gte: from, lte: to } },
      }),
    ]);

    const roomRevenue = invoices
      .filter((i) => i.invoiceType === 'ROOM')
      .reduce((s, i) => s + i.grandTotal, 0);
    const hallRevenue = invoices
      .filter((i) => i.invoiceType === 'HALL')
      .reduce((s, i) => s + i.grandTotal, 0);
    const restaurantRevenue = restaurantOrders.reduce((s, o) => s + o.totalAmount, 0);
    const externalFoodRevenue = externalOrders.reduce((s, o) => s + o.billValue, 0);
    const barRevenue = barOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const totalCgst = invoices.reduce((s, i) => s + i.cgst, 0);
    const totalSgst = invoices.reduce((s, i) => s + i.sgst, 0);

    res.json({
      from,
      to,
      totals: {
        roomRevenue,
        hallRevenue,
        restaurantRevenue,
        externalFoodRevenue,
        barRevenue,
        totalRevenue:
          roomRevenue + hallRevenue + restaurantRevenue + externalFoodRevenue + barRevenue,
        totalExpenses,
        netFlow:
          roomRevenue +
          hallRevenue +
          restaurantRevenue +
          externalFoodRevenue +
          barRevenue -
          totalExpenses,
        totalCgst,
        totalSgst,
      },
      invoices,
    });
  }),
);

export default router;
