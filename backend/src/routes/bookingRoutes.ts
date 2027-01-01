import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { sendAutoWhatsAppForBooking } from '../services/autoWhatsAppService.js';
import { formatIstTime, getIstDateString } from '../services/dailyFlowService.js';
import {
  assignNextVoucherNumber,
  ensureCustomerPortalCode,
  generatePortalCode,
  round2,
} from '../services/guestPortalService.js';
import { triggerResAvenueInventorySync } from '../services/resavenueService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { enumerateStayDates, todayIsoDate } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

const ALLOWED_CUSTOMER_KYC_FIELDS = [
  'company',
  'email',
  'phoneNumber',
  'dob',
  'fatherHusbandName',
  'gender',
  'maritalStatus',
  'occupation',
  'nationality',
  'idType',
  'idNo',
  'state',
  'gstinNo',
  'idFrontUrl',
  'idBackUrl',
  'facePhotoUrl',
] as const;

const URL_KYC_FIELDS = new Set(['idFrontUrl', 'idBackUrl', 'facePhotoUrl']);

function sanitizeUploadUrl(val: unknown): string {
  const str = String(val ?? '').trim();
  if (!str || str.length > 1000) return '';
  return /^(https?:\/\/|\/uploads\/)/i.test(str) ? str : '';
}

function pickCustomerKyc(kyc?: Record<string, unknown>) {
  if (!kyc || typeof kyc !== 'object') return {};
  const out: Record<string, string> = {};
  for (const key of ALLOWED_CUSTOMER_KYC_FIELDS) {
    const val = kyc[key];
    if (val === undefined || val === null) continue;
    const str = String(val).trim();
    if (URL_KYC_FIELDS.has(key)) {
      if (!str) continue;
      if (!/^(https?:\/\/|\/uploads\/)/i.test(str) || str.length > 1000) continue;
      out[key] = str;
    } else {
      out[key] = str;
    }
  }
  return out;
}

const createBookingSchema = z.object({
  roomIds: z.array(z.string().min(1).max(64)).min(1, 'Select at least one room').max(60),
  source: z.string().trim().min(1).default('SELF'),
  bookedByName: z.string().trim().min(1, 'Booked By Name is required'),
  bookedByMobile: z.string().trim().default(''),
  bookedByEmail: z.string().trim().default(''),
  bookedByCompany: z.string().trim().default(''),
  arrivalCustomerName: z.string().trim().default(''),
  arrivalCustomerMobile: z.string().trim().default(''),
  address: z.string().trim().default(''),
  instructions: z.string().trim().default(''),
  printoutRemarks: z.string().trim().default(''),
  checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkInTime: z.string().trim().optional(),
  checkOutTime: z.string().trim().default('12:00 PM'),
  mealPlan: z.enum(['EP', 'CP', 'MAP', 'AP']).default('EP'),
  rateOverrides: z.record(z.string(), z.coerce.number().min(0)).optional(),
  roomSlots: z
    .array(
      z.object({
        roomId: z.string().min(1).max(64),
        stayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        rateCharged: z.coerce.number().min(0).optional(),
      }),
    )
    .max(365)
    .optional(),
  advanceAmount: z.coerce.number().min(0).default(0),
  paymentTxnType: z.string().trim().default('Cash'),
  usePreviousBalance: z.boolean().default(false),
  isInhouse: z.boolean().default(false),
  directCheckIn: z.boolean().default(false),
  whatsappLeadId: z.string().optional(),
  customerKyc: z
    .object({
      gender: z.string().default('MALE'),
      age: z.string().default(''),
      dob: z.string().default(''),
      fatherHusbandName: z.string().default(''),
      maritalStatus: z.string().default('NA'),
      occupation: z.string().default('NA'),
      nationality: z.string().default('Indian'),
      idType: z.string().default('ADHAAR CARD'),
      idNo: z.string().default(''),
      state: z.string().default(''),
      gstinNo: z.string().default(''),
      idFrontUrl: z.string().max(1000).optional(),
      idBackUrl: z.string().max(1000).optional(),
      facePhotoUrl: z.string().max(1000).optional(),
    })
    .optional(),
  purposeOfVisit: z.string().trim().default('Personal'),
  comingFrom: z.string().trim().default(''),
  goingTo: z.string().trim().default(''),
  vehicleType: z.string().trim().default('NA'),
  vehicleNumber: z.string().trim().default(''),
  numberOfPersons: z.coerce.number().int().min(1).max(50).default(1),
  extraBedRate: z.coerce.number().min(0).default(0),
  accompanying: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        phoneNumber: z.string().trim().max(30).default(''),
        age: z.string().default(''),
        relation: z.string().default(''),
        idType: z.string().default('ADHAAR CARD'),
        idNo: z.string().default(''),
        idFrontUrl: z.string().max(1000).optional(),
        idBackUrl: z.string().max(1000).optional(),
        facePhotoUrl: z.string().max(1000).optional(),
      }),
    )
    .max(20)
    .default([]),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: Record<string, unknown> = {};
    if (status && ['BOOKED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'].includes(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { arrivalCode: { contains: search, mode: 'insensitive' } },
        { bookedByName: { contains: search, mode: 'insensitive' } },
        { arrivalCustomerName: { contains: search, mode: 'insensitive' } },
        { bookedByMobile: { contains: search, mode: 'insensitive' } },
        { source: { contains: search, mode: 'insensitive' } },
      ];
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        rooms: { include: { room: true } },
        payments: true,
        services: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    res.json({ bookings });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const booking = await prisma.booking.findUnique({
      where: { id: String(req.params.id) },
      include: {
        customer: true,
        rooms: { include: { room: true }, orderBy: { stayDate: 'asc' } },
        accompanying: true,
        payments: { orderBy: { paidAt: 'desc' } },
        services: { include: { room: true }, orderBy: { createdAt: 'desc' } },
        invoices: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!booking) throw Errors.notFound('Booking not found');
    res.json({ booking });
  }),
);

router.post(
  '/',
  validate({ body: createBookingSchema }),
  asyncHandler(async (req, res) => {
    const data = req.body as z.infer<typeof createBookingSchema>;
    // Support exact per-(roomId, stayDate) slots (from Room Booking Status) OR uniform date range
    const dedupedSlots = (() => {
      if (!data.roomSlots || data.roomSlots.length === 0) return null;
      const seen = new Set<string>();
      const out: { roomId: string; stayDate: string; rateCharged?: number }[] = [];
      for (const s of data.roomSlots) {
        const key = `${s.roomId}__${s.stayDate}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(s);
      }
      return out;
    })();

    const stayDates = enumerateStayDates(data.checkInDate, data.checkOutDate);
    const targetRoomIds = dedupedSlots
      ? Array.from(new Set(dedupedSlots.map((s) => s.roomId)))
      : data.roomIds;

    const addOneDay = (dateStr: string) => {
      const [y, m, d] = dateStr.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    };

    const effectiveCheckInDate = dedupedSlots
      ? [...dedupedSlots.map((s) => s.stayDate)].sort()[0]
      : data.checkInDate;
    const effectiveCheckOutDate = dedupedSlots
      ? addOneDay([...dedupedSlots.map((s) => s.stayDate)].sort().at(-1)!)
      : data.checkOutDate;

    const created = await prisma.$transaction(async (tx) => {
      const rooms = await tx.room.findMany({
        where: { id: { in: targetRoomIds }, status: 'ACTIVE' },
      });
      if (rooms.length !== targetRoomIds.length) {
        throw Errors.badRequest('One or more selected rooms are invalid or inactive');
      }
      const roomById = new Map(rooms.map((r) => [r.id, r]));

      // Check availability across exact selected (roomId, stayDate) pairs
      const conflicts = await tx.bookingRoom.findMany({
        where: dedupedSlots
          ? {
              booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
              OR: dedupedSlots.map((s) => ({ roomId: s.roomId, stayDate: s.stayDate })),
            }
          : {
              roomId: { in: data.roomIds },
              stayDate: { in: stayDates },
              booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
            },
        include: { room: true },
      });

      if (conflicts.length > 0) {
        const list = conflicts.map((c) => `${c.room.roomNumber} (${c.stayDate})`).join(', ');
        throw Errors.conflict(`Room(s) already booked/occupied on: ${list}`);
      }

      // Checkout-day turnover rule:
      // Allow advance BOOKING on a departing guest's checkout date (so ResAvenue & front desk
      // can accept the next guest), but block DIRECT CHECK-IN while the previous guest is still checked in.
      const today = todayIsoDate();
      const todayRoomIds = dedupedSlots
        ? Array.from(new Set(dedupedSlots.filter((s) => s.stayDate <= today).map((s) => s.roomId)))
        : data.checkInDate <= today
          ? data.roomIds
          : [];
      if (data.directCheckIn && todayRoomIds.length > 0) {
        const activeStayConflicts = await tx.bookingRoom.findMany({
          where: {
            roomId: { in: todayRoomIds },
            booking: {
              status: 'CHECKED_IN',
              checkInDate: { lte: today },
            },
          },
          include: { room: true },
        });

        if (activeStayConflicts.length > 0) {
          const activeList = Array.from(
            new Set(activeStayConflicts.map((c) => c.room.roomNumber)),
          ).join(', ');
          throw Errors.conflict(
            `Room(s) ${activeList} still have a checked-in guest. Please check them out first using the 👤 icon.`,
          );
        }
      }

      // Upsert Customer if mobile provided (match normalized last 10 digits)
      let customerId: string | null = null;
      const phoneDigits = (data.bookedByMobile || data.arrivalCustomerMobile || '').replace(/\D/g, '');
      const phone10 = phoneDigits.length > 10 ? phoneDigits.slice(-10) : phoneDigits;
      if (phone10.length >= 7) {
        const kycData = pickCustomerKyc(data.customerKyc);
        const existingCustomer = await tx.customer.findFirst({
          where: {
            OR: [{ mobileNumber: { endsWith: phone10 } }, { phoneNumber: { endsWith: phone10 } }],
          },
          orderBy: { updatedAt: 'desc' },
        });
        if (existingCustomer) {
          customerId = existingCustomer.id;
          // Persist newly uploaded/scanned photo, IDs, company & GSTIN onto the existing customer too
          const kycUpdate: Record<string, string> = {};
          for (const k of ['idFrontUrl', 'idBackUrl', 'facePhotoUrl', 'gstinNo']) {
            if (kycData[k]) kycUpdate[k] = kycData[k];
          }
          const comp = (data.bookedByCompany || kycData.company || '').trim();
          if (comp) kycUpdate.company = comp;
          if (Object.keys(kycUpdate).length > 0) {
            await tx.customer.update({ where: { id: existingCustomer.id }, data: kycUpdate });
          }
        } else {
          const newCust = await tx.customer.create({
            data: {
              portalCode: generatePortalCode(),
              fullName: data.bookedByName,
              mobileNumber: data.bookedByMobile || data.arrivalCustomerMobile,
              email: data.bookedByEmail,
              company: data.bookedByCompany,
              address: data.address,
              source: data.source,
              ...kycData,
            },
          });
          customerId = newCust.id;
        }
      }

      const bookingRoomRows: {
        roomId: string;
        roomNumberSnap: string;
        categoryNameSnap: string;
        actualRate: number;
        rateCharged: number;
        stayDate: string;
      }[] = [];

      let totalRoomAmount = 0;
      if (dedupedSlots) {
        for (const slot of dedupedSlots) {
          const room = roomById.get(slot.roomId)!;
          const rateCharged =
            slot.rateCharged ?? data.rateOverrides?.[room.id] ?? room.baseRate;
          bookingRoomRows.push({
            roomId: room.id,
            roomNumberSnap: room.roomNumber,
            categoryNameSnap: room.categoryName,
            actualRate: room.baseRate,
            rateCharged,
            stayDate: slot.stayDate,
          });
          totalRoomAmount += rateCharged;
        }
      } else {
        for (const room of rooms) {
          const rateCharged = data.rateOverrides?.[room.id] ?? room.baseRate;
          for (const stayDate of stayDates) {
            bookingRoomRows.push({
              roomId: room.id,
              roomNumberSnap: room.roomNumber,
              categoryNameSnap: room.categoryName,
              actualRate: room.baseRate,
              rateCharged,
              stayDate,
            });
            totalRoomAmount += rateCharged;
          }
        }
      }

      const arrivalCode = `MD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;
      if (customerId) {
        await ensureCustomerPortalCode(tx, customerId);
      }
      const nextVoucherNumber = customerId
        ? await assignNextVoucherNumber(tx, customerId)
        : null;

      const booking = await tx.booking.create({
        data: {
          arrivalCode,
          voucherNumber: nextVoucherNumber,
          source: data.source,
          customerId,
          bookedByName: data.bookedByName,
          bookedByMobile: data.bookedByMobile,
          bookedByEmail: data.bookedByEmail,
          bookedByCompany: data.bookedByCompany,
          arrivalCustomerName: data.arrivalCustomerName || data.bookedByName,
          arrivalCustomerMobile: data.arrivalCustomerMobile || data.bookedByMobile,
          address: data.address,
          instructions: data.instructions,
          printoutRemarks: data.printoutRemarks,
          checkInDate: effectiveCheckInDate,
          checkOutDate: effectiveCheckOutDate,
          checkInTime:
            data.checkInTime && data.checkInTime.length > 0
              ? data.checkInTime
              : data.directCheckIn
                ? formatIstTime(new Date())
                : '12:00 PM',
          checkOutTime: data.checkOutTime,
          mealPlan: data.mealPlan,
          purposeOfVisit: data.purposeOfVisit,
          comingFrom: data.comingFrom,
          goingTo: data.goingTo,
          vehicleType: data.vehicleType,
          vehicleNumber: data.vehicleNumber,
          numberOfPersons: data.numberOfPersons,
          extraBedRate: data.extraBedRate,
          status: data.directCheckIn ? 'CHECKED_IN' : 'BOOKED',
          isInhouse: data.isInhouse,
          totalRoomAmount,
          paidAmount: data.advanceAmount,
          whatsappLeadId: data.whatsappLeadId,
          rooms: { create: bookingRoomRows },
          accompanying:
            data.accompanying.length > 0
              ? {
                  create: data.accompanying.map((a) => ({
                    name: a.name.trim(),
                    phoneNumber: a.phoneNumber || '',
                    age: a.age || '',
                    relation: a.relation || '',
                    idType: a.idType || 'ADHAAR CARD',
                    idNo: a.idNo || '',
                    idFrontUrl: sanitizeUploadUrl(a.idFrontUrl),
                    idBackUrl: sanitizeUploadUrl(a.idBackUrl),
                    facePhotoUrl: sanitizeUploadUrl(a.facePhotoUrl),
                  })),
                }
              : undefined,
          payments:
            data.advanceAmount > 0
              ? {
                  create: {
                    amount: data.advanceAmount,
                    txnType: data.paymentTxnType,
                    isAdvance: true,
                    customerId,
                    notes: data.directCheckIn ? 'Check-In Advance' : 'Booking Advance',
                  },
                }
              : undefined,
        },
        include: {
          rooms: { include: { room: true } },
          payments: true,
        },
      });

      // Apply previous Advance (+) or carry forward previous Udhar (-) if opted in
      if (data.usePreviousBalance && customerId) {
        const cust = await tx.customer.findUnique({ where: { id: customerId } });
        const prevBal = Number((cust?.previousBalance || 0).toFixed(2));
        if (prevBal > 0) {
          const dueBeforePrev = Math.max(0, totalRoomAmount + data.extraBedRate - data.advanceAmount);
          const applied = Number(Math.min(prevBal, dueBeforePrev).toFixed(2));
          if (applied > 0) {
            await tx.payment.create({
              data: {
                bookingId: booking.id,
                customerId,
                amount: applied,
                txnType: 'Previous Balance',
                isAdvance: true,
                notes: 'Adjusted from Previous Advance',
              },
            });
            await tx.booking.update({
              where: { id: booking.id },
              data: { paidAmount: data.advanceAmount + applied },
            });
            await tx.customer.update({
              where: { id: customerId },
              data: { previousBalance: Number((prevBal - applied).toFixed(2)) },
            });
          }
        } else if (prevBal < 0) {
          const udhar = Math.abs(prevBal);
          await tx.roomServiceCharge.create({
            data: {
              bookingId: booking.id,
              serviceType: 'PREVIOUS_BALANCE',
              description: 'Previous Udhar Balance',
              quantity: 1,
              unitPrice: udhar,
              totalAmount: udhar,
            },
          });
          await tx.customer.update({
            where: { id: customerId },
            data: { previousBalance: 0 },
          });
        }
      }

      if (data.whatsappLeadId) {
        await tx.whatsAppLead.updateMany({
          where: { id: data.whatsappLeadId },
          data: { status: 'BOOKED', bookingId: booking.id },
        });
      }

      return booking;
    });

    emitHotelEvent('rooms:updated', { date: effectiveCheckInDate });
    triggerResAvenueInventorySync({
      trigger: data.isInhouse ? 'INHOUSE_LOCK' : data.directCheckIn ? 'DIRECT_CHECKIN' : 'BOOKING_CREATED',
      startDate: effectiveCheckInDate,
      endDate: effectiveCheckOutDate,
    });
    if (!data.isInhouse) {
      void sendAutoWhatsAppForBooking(created.id, data.directCheckIn ? 'CHECKIN' : 'BOOKING');
    }
    res.status(201).json({ booking: created });
  }),
);

router.post(
  '/:id/check-in',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.booking.findUnique({
      where: { id },
      include: {
        rooms: { include: { room: true } },
        invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!existing) throw Errors.notFound('Booking not found');
    if (existing.status !== 'BOOKED') {
      throw Errors.badRequest(`Cannot check in booking with status ${existing.status}`);
    }

    const body = (req.body ?? {}) as {
      source?: string;
      arrivalCustomerName?: string;
      arrivalCustomerMobile?: string;
      address?: string;
      advanceAmount?: number;
      paymentTxnType?: string;
      usePreviousBalance?: boolean;
      extraBedRate?: number;
      purposeOfVisit?: string;
      comingFrom?: string;
      goingTo?: string;
      vehicleType?: string;
      vehicleNumber?: string;
      numberOfPersons?: number;
      checkInTime?: string;
      customerKyc?: {
        company?: string;
        email?: string;
        phoneNumber?: string;
        dob?: string;
        fatherHusbandName?: string;
        gender?: string;
        age?: string;
        maritalStatus?: string;
        occupation?: string;
        nationality?: string;
        idType?: string;
        idNo?: string;
        state?: string;
        gstinNo?: string;
        idFrontUrl?: string;
        idBackUrl?: string;
        facePhotoUrl?: string;
      };
      accompanying?: {
        name: string;
        phoneNumber?: string;
        age?: string;
        relation?: string;
        idType?: string;
        idNo?: string;
        idFrontUrl?: string;
        idBackUrl?: string;
        facePhotoUrl?: string;
      }[];
    };

    const advance = Number(body.advanceAmount) || 0;

    const updated = await prisma.$transaction(async (tx) => {
      // Prevent checking in a new guest until the previous CHECKED_IN guest in the same room checks out
      const roomIds = Array.from(new Set(existing.rooms.map((r) => r.roomId)));
      if (roomIds.length > 0) {
        const stillOccupied = await tx.bookingRoom.findMany({
          where: {
            roomId: { in: roomIds },
            bookingId: { not: id },
            booking: { status: 'CHECKED_IN' },
          },
          include: { room: true, booking: { select: { arrivalCustomerName: true, bookedByName: true } } },
        });
        if (stillOccupied.length > 0) {
          const details = Array.from(
            new Set(
              stillOccupied.map(
                (o) => `${o.room.roomNumber} (${o.booking.arrivalCustomerName || o.booking.bookedByName})`,
              ),
            ),
          ).join(', ');
          throw Errors.conflict(
            `Cannot check in yet — previous guest is still checked in for room(s): ${details}. Please check them out first using the 👤 icon.`,
          );
        }
      }

      if (advance > 0) {
        await tx.payment.create({
          data: {
            bookingId: id,
            customerId: existing.customerId,
            amount: advance,
            txnType: body.paymentTxnType || 'Cash',
            isAdvance: true,
            notes: 'Check-In Advance',
          },
        });
      }

      let customerId = existing.customerId;
      if (body.customerKyc || body.arrivalCustomerName) {
        const kycData = {
          fullName: body.arrivalCustomerName || existing.arrivalCustomerName || existing.bookedByName,
          mobileNumber: body.arrivalCustomerMobile || existing.arrivalCustomerMobile || existing.bookedByMobile,
          address: body.address ?? existing.address,
          source: body.source ?? existing.source,
          ...pickCustomerKyc(body.customerKyc),
        };
        if (customerId) {
          await tx.customer.update({ where: { id: customerId }, data: kycData });
        } else {
          const pDigits = (kycData.mobileNumber || '').replace(/\D/g, '');
          const p10 = pDigits.length > 10 ? pDigits.slice(-10) : pDigits;
          const foundCust =
            p10.length >= 7
              ? await tx.customer.findFirst({
                  where: {
                    OR: [{ mobileNumber: { endsWith: p10 } }, { phoneNumber: { endsWith: p10 } }],
                  },
                  orderBy: { updatedAt: 'desc' },
                })
              : null;
          if (foundCust) {
            await tx.customer.update({ where: { id: foundCust.id }, data: kycData });
            customerId = foundCust.id;
          } else {
            const createdCust = await tx.customer.create({
              data: { ...kycData, portalCode: generatePortalCode() },
            });
            customerId = createdCust.id;
          }
        }
      }

      if (customerId) {
        await ensureCustomerPortalCode(tx, customerId);
        if (!existing.voucherNumber) {
          const nextV = await assignNextVoucherNumber(tx, customerId);
          await tx.booking.update({ where: { id }, data: { voucherNumber: nextV } });
        }
      }

      let prevAdvanceApplied = 0;
      if (body.usePreviousBalance && customerId) {
        const cust = await tx.customer.findUnique({ where: { id: customerId } });
        const prevBal = Number((cust?.previousBalance || 0).toFixed(2));
        if (prevBal > 0) {
          const stayBill =
            existing.totalRoomAmount +
            (body.extraBedRate !== undefined ? Number(body.extraBedRate) : existing.extraBedRate);
          const dueBeforePrev = Math.max(0, stayBill - (existing.paidAmount + advance));
          const applied = Number(Math.min(prevBal, dueBeforePrev).toFixed(2));
          if (applied > 0) {
            prevAdvanceApplied = applied;
            await tx.payment.create({
              data: {
                bookingId: id,
                customerId,
                amount: applied,
                txnType: 'Previous Balance',
                isAdvance: true,
                notes: 'Adjusted from Previous Advance',
              },
            });
            await tx.customer.update({
              where: { id: customerId },
              data: { previousBalance: Number((prevBal - applied).toFixed(2)) },
            });
          }
        } else if (prevBal < 0) {
          const udhar = Math.abs(prevBal);
          await tx.roomServiceCharge.create({
            data: {
              bookingId: id,
              serviceType: 'PREVIOUS_BALANCE',
              description: 'Previous Udhar Balance',
              quantity: 1,
              unitPrice: udhar,
              totalAmount: udhar,
            },
          });
          await tx.customer.update({
            where: { id: customerId },
            data: { previousBalance: 0 },
          });
        }
      }

      if (body.accompanying && body.accompanying.length > 0) {
        await tx.accompanyingGuest.deleteMany({ where: { bookingId: id } });
        await tx.accompanyingGuest.createMany({
          data: body.accompanying
            .filter((a) => a.name.trim())
            .map((a) => ({
              bookingId: id,
              name: a.name.trim(),
              phoneNumber: (a.phoneNumber || '').trim(),
              age: a.age || '',
              relation: a.relation || '',
              idType: a.idType || 'ADHAAR CARD',
              idNo: a.idNo || '',
              idFrontUrl: sanitizeUploadUrl(a.idFrontUrl),
              idBackUrl: sanitizeUploadUrl(a.idBackUrl),
              facePhotoUrl: sanitizeUploadUrl(a.facePhotoUrl),
            })),
        });
      }

      return tx.booking.update({
        where: { id },
        data: {
          status: 'CHECKED_IN',
          customerId,
          checkInTime: body.checkInTime?.trim() || formatIstTime(new Date()),
          arrivalCustomerName: body.arrivalCustomerName || existing.arrivalCustomerName,
          arrivalCustomerMobile: body.arrivalCustomerMobile || existing.arrivalCustomerMobile,
          address: body.address ?? existing.address,
          purposeOfVisit: body.purposeOfVisit ?? existing.purposeOfVisit,
          comingFrom: body.comingFrom ?? existing.comingFrom,
          goingTo: body.goingTo ?? existing.goingTo,
          vehicleType: body.vehicleType ?? existing.vehicleType,
          vehicleNumber: body.vehicleNumber ?? existing.vehicleNumber,
          numberOfPersons:
            body.numberOfPersons !== undefined ? Number(body.numberOfPersons) : existing.numberOfPersons,
          extraBedRate:
            body.extraBedRate !== undefined ? Number(body.extraBedRate) : existing.extraBedRate,
          paidAmount: existing.paidAmount + advance + prevAdvanceApplied,
        },
        include: { rooms: { include: { room: true } }, payments: true },
      });
    });

    emitHotelEvent('rooms:updated', { date: existing.checkInDate });
    triggerResAvenueInventorySync({
      trigger: 'BOOKING_CHECKED_IN',
      startDate: existing.checkInDate,
      endDate: existing.checkOutDate,
    });
    void sendAutoWhatsAppForBooking(id, 'CHECKIN', { isPrebookedCheckIn: true });
    res.json({ booking: updated });
  }),
);

router.post(
  '/:id/shift-room',
  validate({
    body: z.object({
      fromRoomId: z.string().min(1),
      toRoomId: z.string().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { fromRoomId, toRoomId } = req.body as { fromRoomId: string; toRoomId: string };

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { rooms: true },
    });
    if (!booking) throw Errors.notFound('Booking not found');

    const targetStayDates = booking.rooms
      .filter((r) => r.roomId === fromRoomId)
      .map((r) => r.stayDate);

    if (targetStayDates.length === 0) {
      throw Errors.badRequest('Source room is not part of this booking');
    }

    await prisma.$transaction(async (tx) => {
      const conflicts = await tx.bookingRoom.findMany({
        where: {
          roomId: toRoomId,
          stayDate: { in: targetStayDates },
          booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
        },
      });
      if (conflicts.length > 0) {
        throw Errors.conflict('Destination room is already occupied on one or more dates');
      }

      await tx.bookingRoom.updateMany({
        where: { bookingId: id, roomId: fromRoomId },
        data: { roomId: toRoomId },
      });
    });

    emitHotelEvent('rooms:updated', { date: booking.checkInDate });
    triggerResAvenueInventorySync({
      trigger: 'ROOM_SHIFTED',
      startDate: booking.checkInDate,
      endDate: booking.checkOutDate,
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/services',
  validate({
    body: z.object({
      roomId: z.string().optional(),
      serviceType: z.string().trim().default('ROOM_SERVICE'),
      description: z.string().trim().min(1),
      quantity: z.coerce.number().int().min(1).default(1),
      unitPrice: z.coerce.number().min(0),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const body = req.body as {
      roomId?: string;
      serviceType: string;
      description: string;
      quantity: number;
      unitPrice: number;
    };

    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) throw Errors.notFound('Booking not found');

    const service = await prisma.roomServiceCharge.create({
      data: {
        bookingId: id,
        roomId: body.roomId || null,
        serviceType: body.serviceType,
        description: body.description,
        quantity: body.quantity,
        unitPrice: body.unitPrice,
        totalAmount: body.quantity * body.unitPrice,
      },
    });

    emitHotelEvent('booking:updated', { bookingId: id, kind: 'service' });
    res.status(201).json({ service });
  }),
);

router.post(
  '/:id/payments',
  validate({
    body: z.object({
      amount: z.coerce.number().positive(),
      txnType: z.string().trim().default('Cash'),
      isAdvance: z.boolean().default(true),
      notes: z.string().trim().default(''),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const body = req.body as {
      amount: number;
      txnType: string;
      isAdvance: boolean;
      notes: string;
    };

    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) throw Errors.notFound('Booking not found');

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          bookingId: id,
          customerId: booking.customerId,
          amount: body.amount,
          txnType: body.txnType,
          isAdvance: body.isAdvance,
          notes: body.notes,
        },
      });
      const updatedBooking = await tx.booking.update({
        where: { id },
        data: { paidAmount: booking.paidAmount + body.amount },
      });
      return { payment, booking: updatedBooking };
    });

    emitHotelEvent('booking:updated', { bookingId: id, kind: 'payment' });
    res.status(201).json(result);
  }),
);

router.post(
  '/:id/check-out',
  validate({
    body: z.object({
      discount: z.coerce.number().min(0).default(0),
      settlementAmount: z.coerce.number().min(0).default(0),
      txnType: z.string().trim().default('Cash'),
      markUnpaid: z.boolean().default(false),
      markUdhaar: z.boolean().default(false),
      gstRatePercent: z.coerce.number().min(0).max(28).default(5),
      gstInclusive: z.boolean().default(true),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const body = req.body as {
      discount: number;
      settlementAmount: number;
      txnType: string;
      markUnpaid: boolean;
      markUdhaar: boolean;
      gstRatePercent: number;
      gstInclusive: boolean;
    };

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        services: true,
        payments: true,
        customer: true,
        rooms: { include: { room: true }, orderBy: { stayDate: 'asc' } },
      },
    });
    if (!booking) throw Errors.notFound('Booking not found');

    const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

    // Business rule:
    // - Room Rent (+ Extra Bed) and Food Bills are GST-INCLUSIVE (default 5% = 2.5% CGST + 2.5% SGST).
    // - Miscellaneous Bills carry NO GST (0%).
    const roomGross = booking.totalRoomAmount + booking.extraBedRate;
    const foodTotal = booking.services
      .filter((item) => item.serviceType === 'FOOD')
      .reduce((s, item) => s + item.totalAmount, 0);
    const miscTotal = booking.services
      .filter((item) => item.serviceType !== 'FOOD')
      .reduce((s, item) => s + item.totalAmount, 0);

    const effectiveDiscount = body.discount;
    const allocatedRoomDisc = Math.min(roomGross, booking.roomDiscount || 0);
    const allocatedFoodDisc = Math.min(foodTotal, booking.foodDiscount || 0);
    const allocatedMiscDisc = Math.min(miscTotal, booking.otherDiscount || 0);
    const allocatedSum = allocatedRoomDisc + allocatedFoodDisc + allocatedMiscDisc;

    let roomNet = Math.max(0, roomGross - allocatedRoomDisc);
    let foodNet = Math.max(0, foodTotal - allocatedFoodDisc);
    let miscNet = Math.max(0, miscTotal - allocatedMiscDisc);

    // Apply any difference between body.discount and stored per-bucket discounts
    const extraDisc = Math.max(0, effectiveDiscount - allocatedSum);
    if (extraDisc > 0) {
      let rem = extraDisc;
      const takeRoom = Math.min(roomNet, rem);
      roomNet -= takeRoom;
      rem -= takeRoom;
      const takeFood = Math.min(foodNet, rem);
      foodNet -= takeFood;
      rem -= takeFood;
      miscNet = Math.max(0, miscNet - rem);
    }

    const taxableGross = round2(roomNet + foodNet);
    const rate = body.gstRatePercent;
    let subtotal: number;
    let cgst: number;
    let sgst: number;
    let grandTotal: number;

    if (body.gstInclusive) {
      const taxableBase = rate > 0 ? round2(taxableGross / (1 + rate / 100)) : taxableGross;
      const totalGst = round2(taxableGross - taxableBase);
      cgst = round2(totalGst / 2);
      sgst = round2(totalGst - cgst);
      subtotal = round2(taxableBase + miscNet);
      grandTotal = round2(taxableGross + miscNet);
    } else {
      const totalGst = round2((taxableGross * rate) / 100);
      cgst = round2(totalGst / 2);
      sgst = round2(totalGst - cgst);
      subtotal = round2(taxableGross + miscNet);
      grandTotal = round2(taxableGross + totalGst + miscNet);
    }

    const totalPaid = round2(booking.paidAmount + body.settlementAmount);
    const isShortPaid = totalPaid < grandTotal - 0.01;

    const result = await prisma.$transaction(async (tx) => {
      if (body.settlementAmount > 0) {
        await tx.payment.create({
          data: {
            bookingId: id,
            customerId: booking.customerId,
            amount: body.settlementAmount,
            txnType: body.txnType,
            isAdvance: false,
            notes: 'Checkout Settlement',
          },
        });
      }

      const invoiceNumber = `INV-${new Date().getFullYear()}-${String(booking.bookingNumber).padStart(5, '0')}-${Date.now().toString().slice(-4)}`;
      const frozenSnapshot = {
        capturedAt: new Date().toISOString(),
        booking: {
          arrivalCode: booking.arrivalCode,
          source: booking.source,
          checkInDate: booking.checkInDate,
          checkOutDate: booking.checkOutDate,
          checkInTime: booking.checkInTime,
          checkOutTime: booking.checkOutTime,
          mealPlan: booking.mealPlan,
          extraBedRate: booking.extraBedRate,
        },
        roomStays: booking.rooms.map((r) => ({
          roomNumber: r.roomNumberSnap || r.room.roomNumber,
          roomType: r.room.roomType,
          categoryName: r.categoryNameSnap || r.room.categoryName,
          stayDate: r.stayDate,
          actualRate: r.actualRate,
          rateCharged: r.rateCharged,
        })),
        services: booking.services.map((s) => ({
          serviceType: s.serviceType,
          description: s.description,
          quantity: s.quantity,
          unitPrice: s.unitPrice,
          totalAmount: s.totalAmount,
          createdAt: s.createdAt.toISOString(),
        })),
        payments: booking.payments.map((p) => ({
          amount: p.amount,
          txnType: p.txnType,
          isAdvance: p.isAdvance,
          notes: p.notes,
          paidAt: p.paidAt.toISOString(),
        })),
        gst: {
          roomGross,
          foodTotal,
          miscTotal,
          subtotal,
          cgst,
          sgst,
          discount: effectiveDiscount,
          grandTotal,
          totalPaid,
          gstRatePercent: body.gstRatePercent,
          gstInclusive: body.gstInclusive,
        },
      };
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          invoiceType: 'ROOM',
          bookingId: id,
          customerName: booking.arrivalCustomerName || booking.bookedByName,
          customerGstin: booking.customer?.gstinNo ?? '',
          address: booking.address,
          subtotal,
          cgst,
          sgst,
          discount: effectiveDiscount,
          grandTotal,
          paidAmount: totalPaid,
          isUnpaid: body.markUnpaid || isShortPaid,
          isUdhaar: body.markUdhaar,
          snapshot: frozenSnapshot,
          issuedDate: todayIsoDate(),
        },
      });

      const updatedBooking = await tx.booking.update({
        where: { id },
        data: {
          status: 'CHECKED_OUT',
          discountAmount: effectiveDiscount,
          paidAmount: totalPaid,
          isUnpaid: body.markUnpaid || isShortPaid,
          isUdhaar: body.markUdhaar,
        },
      });

      const roomIdsToDirty = Array.from(new Set(booking.rooms.map((r) => r.roomId)));
      if (roomIdsToDirty.length > 0) {
        await tx.room.updateMany({
          where: { id: { in: roomIdsToDirty } },
          data: { housekeepingStatus: 'DIRTY' },
        });
      }

      // Update Customer's running Previous Balance:
      // Negative = Udhar owed to hotel, Positive = Extra advance credit for next visit
      const netDiff = Number((totalPaid - grandTotal).toFixed(2));
      let customerBalanceUpdated: number | null = null;
      if (Math.abs(netDiff) >= 0.01) {
        let linkedCustomerId = booking.customerId;
        if (!linkedCustomerId) {
          const pDigits = (booking.arrivalCustomerMobile || booking.bookedByMobile || '').replace(/\D/g, '');
          const p10 = pDigits.length > 10 ? pDigits.slice(-10) : pDigits;
          if (p10.length >= 7) {
            const matched = await tx.customer.findFirst({
              where: {
                OR: [{ mobileNumber: { endsWith: p10 } }, { phoneNumber: { endsWith: p10 } }],
              },
              orderBy: { updatedAt: 'desc' },
            });
            if (matched) {
              linkedCustomerId = matched.id;
            } else {
              const createdCust = await tx.customer.create({
                data: {
                  portalCode: generatePortalCode(),
                  fullName: booking.arrivalCustomerName || booking.bookedByName,
                  mobileNumber: booking.arrivalCustomerMobile || booking.bookedByMobile,
                  address: booking.address,
                  source: booking.source,
                },
              });
              linkedCustomerId = createdCust.id;
            }
          }
        }
        if (linkedCustomerId) {
          const existingCust = await tx.customer.findUnique({ where: { id: linkedCustomerId } });
          const nextBal = Number(((existingCust?.previousBalance || 0) + netDiff).toFixed(2));
          await tx.customer.update({
            where: { id: linkedCustomerId },
            data: { previousBalance: nextBal },
          });
          customerBalanceUpdated = nextBal;
        }
      }

      return { booking: updatedBooking, invoice, customerBalanceDelta: netDiff, customerNewBalance: customerBalanceUpdated };
    });

    emitHotelEvent('rooms:updated', { date: booking.checkInDate });
    triggerResAvenueInventorySync({
      trigger: 'BOOKING_CHECKED_OUT',
      startDate: todayIsoDate(),
      endDate: booking.checkOutDate >= todayIsoDate() ? booking.checkOutDate : todayIsoDate(),
    });
    res.json(result);
  }),
);

router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.booking.findUnique({
      where: { id },
      include: {
        rooms: { include: { room: true } },
        invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!existing) throw Errors.notFound('Booking not found');

    const updated = await prisma.booking.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    emitHotelEvent('rooms:updated', { date: existing.checkInDate });
    triggerResAvenueInventorySync({
      trigger: 'BOOKING_CANCELLED',
      startDate: existing.checkInDate,
      endDate: existing.checkOutDate,
    });
    res.json({ booking: updated });
  }),
);

router.patch(
  '/:id/details',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.booking.findUnique({
      where: { id },
      include: {
        rooms: { include: { room: true } },
        invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!existing) throw Errors.notFound('Booking not found');

    const body = (req.body ?? {}) as {
      bookedByName?: string;
      bookedByMobile?: string;
      arrivalCustomerName?: string;
      arrivalCustomerMobile?: string;
      address?: string;
      instructions?: string;
      printoutRemarks?: string;
      checkOutDate?: string;
      checkOutTime?: string;
      extraBedRate?: number;
      isUdhaar?: boolean;
      udhaarName?: string;
      eCheckInCompleted?: boolean;
      totalRoomAmount?: number;
      roomRates?: { id: string; rateCharged: number }[];
    };

    let nextTotalRoomAmount =
      body.totalRoomAmount !== undefined ? Number(body.totalRoomAmount) : existing.totalRoomAmount;

    if (Array.isArray(body.roomRates) && body.roomRates.length > 0) {
      await Promise.all(
        body.roomRates.map((rr) =>
          prisma.bookingRoom.updateMany({
            where: { id: rr.id, bookingId: id },
            data: { rateCharged: Number(rr.rateCharged) || 0 },
          }),
        ),
      );
      const updatedRooms = await prisma.bookingRoom.findMany({ where: { bookingId: id } });
      nextTotalRoomAmount = updatedRooms.reduce((sum, r) => sum + r.rateCharged, 0);
    }

    const updated = await prisma.booking.update({
      where: { id },
      data: {
        bookedByName: body.bookedByName ?? existing.bookedByName,
        bookedByMobile: body.bookedByMobile ?? existing.bookedByMobile,
        arrivalCustomerName: body.arrivalCustomerName ?? existing.arrivalCustomerName,
        arrivalCustomerMobile: body.arrivalCustomerMobile ?? existing.arrivalCustomerMobile,
        address: body.address ?? existing.address,
        instructions: body.instructions ?? existing.instructions,
        printoutRemarks: body.printoutRemarks ?? existing.printoutRemarks,
        checkOutDate: body.checkOutDate ?? existing.checkOutDate,
        checkOutTime: body.checkOutTime ?? existing.checkOutTime,
        extraBedRate: body.extraBedRate !== undefined ? Number(body.extraBedRate) : existing.extraBedRate,
        isUdhaar: body.isUdhaar !== undefined ? Boolean(body.isUdhaar) : existing.isUdhaar,
        udhaarName: body.udhaarName ?? existing.udhaarName,
        eCheckInCompleted:
          body.eCheckInCompleted !== undefined ? Boolean(body.eCheckInCompleted) : existing.eCheckInCompleted,
        totalRoomAmount: nextTotalRoomAmount,
      },
    });

    // Immutable audit trail: record every Room/OTA price edit (increase OR decrease, multiple edits = multiple rows)
    const prevRoomTotal = round2(existing.totalRoomAmount);
    const nextRoomTotal = round2(nextTotalRoomAmount);
    const deltaRoomTotal = round2(nextRoomTotal - prevRoomTotal);
    if (Math.abs(deltaRoomTotal) >= 0.01) {
      const roomNoLabel = Array.from(
        new Set(existing.rooms.map((r) => r.roomNumberSnap || r.room.roomNumber)),
      ).join(', ');
      const refInvoice = existing.invoices[0]?.invoiceNumber || existing.arrivalCode;
      const gstPart = round2(nextRoomTotal - nextRoomTotal / 1.05);
      await prisma.otaPriceEditLog.create({
        data: {
          bookingId: id,
          invoiceNumber: refInvoice,
          roomNo: roomNoLabel || '-',
          customerName: existing.arrivalCustomerName || existing.bookedByName,
          previousAmount: prevRoomTotal,
          updatedAmount: nextRoomTotal,
          deltaAmount: deltaRoomTotal,
          gstAmount: gstPart,
          reason:
            deltaRoomTotal > 0
              ? 'Room/OTA cost increased from Services page'
              : 'Room/OTA cost decreased from Services page',
          editedByUserId: req.auth?.userId || '',
          editedByName: req.auth?.fullName || '',
          editDate: getIstDateString(),
        },
      });
      emitHotelEvent('finance:updated', { bookingId: id, kind: 'ota-price-edit' });
    }

    if (body.checkOutDate && body.checkOutDate > existing.checkOutDate && existing.rooms.length > 0) {
      const allDates = enumerateStayDates(existing.checkInDate, body.checkOutDate);
      const existingPairs = new Set(existing.rooms.map((r) => `${r.roomId}_${r.stayDate}`));
      const uniqueRooms = Array.from(
        new Map(existing.rooms.map((r) => [r.roomId, r])).values(),
      );
      const toCreate: {
        roomId: string;
        roomNumberSnap: string;
        categoryNameSnap: string;
        actualRate: number;
        rateCharged: number;
        stayDate: string;
      }[] = [];
      let extraTotal = 0;
      for (const ur of uniqueRooms) {
        for (const d of allDates) {
          if (!existingPairs.has(`${ur.roomId}_${d}`)) {
            toCreate.push({
              roomId: ur.roomId,
              roomNumberSnap: ur.roomNumberSnap || ur.room.roomNumber,
              categoryNameSnap: ur.categoryNameSnap || ur.room.categoryName,
              actualRate: ur.actualRate,
              rateCharged: ur.rateCharged,
              stayDate: d,
            });
            extraTotal += ur.rateCharged;
          }
        }
      }
      if (toCreate.length > 0) {
        await prisma.bookingRoom.createMany({
          data: toCreate.map((row) => ({ ...row, bookingId: id })),
          skipDuplicates: true,
        });
        await prisma.booking.update({
          where: { id },
          data: { totalRoomAmount: updated.totalRoomAmount + extraTotal },
        });
      }
    }

    emitHotelEvent('rooms:updated', { date: existing.checkInDate });
    if (body.checkOutDate && body.checkOutDate !== existing.checkOutDate) {
      triggerResAvenueInventorySync({
        trigger: 'STAY_DATE_MODIFIED',
        startDate: existing.checkInDate,
        endDate: body.checkOutDate > existing.checkOutDate ? body.checkOutDate : existing.checkOutDate,
      });
    }
    res.json({ booking: updated });
  }),
);

router.post(
  '/:id/discount',
  validate({
    body: z.object({
      roomDiscount: z.coerce.number().min(0).default(0),
      foodDiscount: z.coerce.number().min(0).default(0),
      otherDiscount: z.coerce.number().min(0).default(0),
      description: z.string().default(''),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { roomDiscount, foodDiscount, otherDiscount, description } = req.body as {
      roomDiscount: number;
      foodDiscount: number;
      otherDiscount: number;
      description: string;
    };
    const totalDiscount = roomDiscount + foodDiscount + otherDiscount;
    const updated = await prisma.booking.update({
      where: { id },
      data: {
        roomDiscount,
        foodDiscount,
        otherDiscount,
        discountAmount: totalDiscount,
        discountDescription: description,
      },
    });
    emitHotelEvent('booking:updated', { bookingId: id, kind: 'discount' });
    res.json({ booking: updated });
  }),
);

router.post(
  '/:id/refund',
  validate({
    body: z.object({
      amount: z.coerce.number().positive(),
      txnType: z.string().default('Cash'),
      notes: z.string().default('Refund'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { amount, txnType, notes } = req.body as {
      amount: number;
      txnType: string;
      notes: string;
    };
    const existing = await prisma.booking.findUnique({
      where: { id },
      include: {
        rooms: { include: { room: true } },
        invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!existing) throw Errors.notFound('Booking not found');

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          bookingId: id,
          customerId: existing.customerId,
          amount: -Math.abs(amount),
          txnType,
          isAdvance: false,
          notes,
        },
      });
      const booking = await tx.booking.update({
        where: { id },
        data: { paidAmount: Math.max(0, existing.paidAmount - Math.abs(amount)) },
      });
      return { payment, booking };
    });
    emitHotelEvent('booking:updated', { bookingId: id, kind: 'refund' });
    res.status(201).json(result);
  }),
);

router.patch(
  '/:id/kyc-docs',
  validate({
    body: z.object({
      facePhotoUrl: z.string().max(1000).optional(),
      idFrontUrl: z.string().max(1000).optional(),
      idBackUrl: z.string().max(1000).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { facePhotoUrl, idFrontUrl, idBackUrl } = req.body as {
      facePhotoUrl?: string;
      idFrontUrl?: string;
      idBackUrl?: string;
    };

    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) throw Errors.notFound('Booking not found');

    const updateData: { facePhotoUrl?: string; idFrontUrl?: string; idBackUrl?: string } = {};
    if (facePhotoUrl !== undefined) updateData.facePhotoUrl = facePhotoUrl;
    if (idFrontUrl !== undefined) updateData.idFrontUrl = idFrontUrl;
    if (idBackUrl !== undefined) updateData.idBackUrl = idBackUrl;

    let customerId = booking.customerId;
    if (!customerId) {
      const mobile = (booking.arrivalCustomerMobile || booking.bookedByMobile || '').trim();
      const existing = mobile
        ? await prisma.customer.findFirst({ where: { mobileNumber: mobile } })
        : null;
      if (existing) {
        customerId = existing.id;
      } else {
        const created = await prisma.customer.create({
          data: {
            portalCode: generatePortalCode(),
            fullName: booking.arrivalCustomerName || booking.bookedByName,
            mobileNumber: mobile,
            phoneNumber: mobile,
            email: booking.bookedByEmail || '',
            address: booking.address || '',
            source: booking.source || 'SELF',
            ...updateData,
          },
        });
        customerId = created.id;
      }
      await prisma.booking.update({ where: { id }, data: { customerId } });
    }

    const customer = await prisma.customer.update({
      where: { id: customerId },
      data: updateData,
    });

    emitHotelEvent('booking:updated', { bookingId: id, kind: 'kyc' });
    res.json({ customer });
  }),
);

export default router;
