import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import {
  assignNextVoucherNumber,
  ensureCustomerPortalCode,
  generatePortalCode,
} from '../services/guestPortalService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/halls',
  asyncHandler(async (_req, res) => {
    const halls = await prisma.hall.findMany({ orderBy: { name: 'asc' } });
    res.json({ halls });
  }),
);

router.post(
  '/halls',
  validate({
    body: z.object({
      name: z.string().trim().min(1),
      floorNo: z.coerce.number().int().default(0),
      hallType: z.string().trim().default('BANQUET'),
      rate: z.coerce.number().min(0).default(10000),
      description: z.string().trim().default(''),
    }),
  }),
  asyncHandler(async (req, res) => {
    const hall = await prisma.hall.create({ data: req.body });
    res.status(201).json({ hall });
  }),
);

router.get(
  '/bookings',
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const bookings = await prisma.hallBooking.findMany({
      where: status ? { status } : undefined,
      include: { hall: true, payments: true },
      orderBy: { functionDate: 'desc' },
      take: 150,
    });
    res.json({ bookings });
  }),
);

router.post(
  '/bookings',
  validate({
    body: z.object({
      hallId: z.string().min(1),
      functionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      shift: z.enum(['FIRST', 'SECOND', 'THIRD']),
      typeOfFunction: z.string().trim().default('Others'),
      minGuaranteedAmount: z.coerce.number().min(0).default(0),
      startTime: z.string().trim().default('10:00 AM'),
      endTime: z.string().trim().default('04:00 PM'),
      customerName: z.string().trim().min(1),
      customerMobile: z.string().trim().default(''),
      customerEmail: z.string().trim().default(''),
      company: z.string().trim().default(''),
      address: z.string().trim().default(''),
      instructions: z.string().trim().default(''),
      printoutRemarks: z.string().trim().default(''),
      advanceAmount: z.coerce.number().min(0).default(0),
      paymentTxnType: z.string().trim().default('Cash'),
      usePreviousBalance: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const data = req.body as {
      hallId: string;
      functionDate: string;
      shift: 'FIRST' | 'SECOND' | 'THIRD';
      typeOfFunction: string;
      minGuaranteedAmount: number;
      startTime: string;
      endTime: string;
      customerName: string;
      customerMobile: string;
      customerEmail: string;
      company: string;
      address: string;
      instructions: string;
      printoutRemarks: string;
      advanceAmount: number;
      paymentTxnType: string;
      usePreviousBalance: boolean;
    };

    const conflict = await prisma.hallBooking.findFirst({
      where: {
        hallId: data.hallId,
        functionDate: data.functionDate,
        shift: data.shift,
        status: { not: 'CANCELLED' },
      },
    });
    if (conflict) {
      throw Errors.conflict('This hall and shift is already booked on the selected date');
    }

    const booking = await prisma.$transaction(async (tx) => {
      let customerId: string | null = null;
      let prevAdvanceApplied = 0;
      let nextMinGuaranteed = data.minGuaranteedAmount;

      const pDigits = (data.customerMobile || '').replace(/\D/g, '');
      const p10 = pDigits.length > 10 ? pDigits.slice(-10) : pDigits;
      if (p10.length >= 7) {
        const cust = await tx.customer.findFirst({
          where: {
            OR: [{ mobileNumber: { endsWith: p10 } }, { phoneNumber: { endsWith: p10 } }],
          },
          orderBy: { updatedAt: 'desc' },
        });
        if (cust) {
          customerId = cust.id;
          if (data.usePreviousBalance) {
            const prevBal = Number((cust.previousBalance || 0).toFixed(2));
            if (prevBal > 0) {
              const due = Math.max(0, data.minGuaranteedAmount - data.advanceAmount);
              const applied = Number(Math.min(prevBal, due).toFixed(2));
              if (applied > 0) {
                prevAdvanceApplied = applied;
                await tx.customer.update({
                  where: { id: cust.id },
                  data: { previousBalance: Number((prevBal - applied).toFixed(2)) },
                });
              }
            } else if (prevBal < 0) {
              nextMinGuaranteed = Number((data.minGuaranteedAmount + Math.abs(prevBal)).toFixed(2));
              await tx.customer.update({
                where: { id: cust.id },
                data: { previousBalance: 0 },
              });
            }
          }
        }
      }

      const paymentsToCreate: { amount: number; txnType: string; isAdvance: boolean; notes: string; customerId: string | null }[] = [];
      if (data.advanceAmount > 0) {
        paymentsToCreate.push({
          amount: data.advanceAmount,
          txnType: data.paymentTxnType,
          isAdvance: true,
          notes: 'Hall Advance',
          customerId,
        });
      }
      if (prevAdvanceApplied > 0) {
        paymentsToCreate.push({
          amount: prevAdvanceApplied,
          txnType: 'Previous Balance',
          isAdvance: true,
          notes: 'Adjusted from Previous Advance',
          customerId,
        });
      }

      if (!customerId && data.customerName.trim()) {
        const createdCust = await tx.customer.create({
          data: {
            portalCode: generatePortalCode(),
            fullName: data.customerName.trim(),
            mobileNumber: data.customerMobile || '',
            email: data.customerEmail || '',
            company: data.company || '',
            address: data.address || '',
            source: 'HALL',
          },
          select: { id: true },
        });
        customerId = createdCust.id;
      }

      if (customerId) {
        await ensureCustomerPortalCode(tx, customerId);
      }
      const nextVoucherNumber = customerId
        ? await assignNextVoucherNumber(tx, customerId)
        : null;

      return tx.hallBooking.create({
        data: {
          hallId: data.hallId,
          customerId,
          voucherNumber: nextVoucherNumber,
          functionDate: data.functionDate,
          shift: data.shift,
          typeOfFunction: data.typeOfFunction,
          minGuaranteedAmount: nextMinGuaranteed,
          startTime: data.startTime,
          endTime: data.endTime,
          customerName: data.customerName,
          customerMobile: data.customerMobile,
          customerEmail: data.customerEmail,
          company: data.company,
          address: data.address,
          instructions: data.instructions,
          printoutRemarks: data.printoutRemarks,
          paidAmount: data.advanceAmount + prevAdvanceApplied,
          payments: paymentsToCreate.length > 0 ? { create: paymentsToCreate } : undefined,
        },
        include: { hall: true, payments: true },
      });
    });

    emitHotelEvent('rooms:updated', { date: data.functionDate });
    res.status(201).json({ booking });
  }),
);

router.post(
  '/bookings/:id/cancel',
  asyncHandler(async (req, res) => {
    const updated = await prisma.hallBooking.update({
      where: { id: String(req.params.id) },
      data: { status: 'CANCELLED' },
    });
    emitHotelEvent('rooms:updated', { date: updated.functionDate });
    res.json({ booking: updated });
  }),
);

router.post(
  '/bookings/:id/check-in',
  asyncHandler(async (req, res) => {
    const updated = await prisma.hallBooking.update({
      where: { id: String(req.params.id) },
      data: { status: 'CHECKED_IN' },
    });
    emitHotelEvent('rooms:updated', { date: updated.functionDate });
    res.json({ booking: updated });
  }),
);

router.post(
  '/bookings/:id/check-out',
  asyncHandler(async (req, res) => {
    const existing = await prisma.hallBooking.findUnique({
      where: { id: String(req.params.id) },
      include: { hall: true },
    });
    if (!existing) throw Errors.notFound('Hall booking not found');

    const updated = await prisma.hallBooking.update({
      where: { id: existing.id },
      data: { status: 'CHECKED_OUT' },
    });

    const dirtySet = new Set(
      (existing.hall.dirtyShifts || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    );
    dirtySet.add(existing.shift);
    await prisma.hall.update({
      where: { id: existing.hallId },
      data: { dirtyShifts: Array.from(dirtySet).join(',') },
    });

    emitHotelEvent('rooms:updated', { date: existing.functionDate });
    res.json({ booking: updated });
  }),
);

router.post(
  '/halls/:id/mark-clean',
  asyncHandler(async (req, res) => {
    const hall = await prisma.hall.findUnique({ where: { id: String(req.params.id) } });
    if (!hall) throw Errors.notFound('Hall not found');
    const shift = typeof req.body?.shift === 'string' ? req.body.shift : '';
    const nextDirty = shift
      ? (hall.dirtyShifts || '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s && s !== shift)
          .join(',')
      : '';
    const updated = await prisma.hall.update({
      where: { id: hall.id },
      data: { dirtyShifts: nextDirty },
    });
    emitHotelEvent('rooms:updated', {});
    res.json({ hall: updated });
  }),
);

router.get(
  '/party-plans',
  asyncHandler(async (_req, res) => {
    const plans = await prisma.partyPlan.findMany({ orderBy: { costPerHead: 'asc' } });
    res.json({ plans });
  }),
);

router.post(
  '/party-plans',
  validate({
    body: z.object({
      name: z.string().trim().min(1),
      costPerHead: z.coerce.number().min(0),
      headerGroup: z.string().trim().default('Standard'),
      description: z.string().trim().default(''),
      items: z.array(z.string().max(120)).max(100).default([]),
    }),
  }),
  asyncHandler(async (req, res) => {
    const plan = await prisma.partyPlan.create({ data: req.body });
    res.status(201).json({ plan });
  }),
);

export default router;
