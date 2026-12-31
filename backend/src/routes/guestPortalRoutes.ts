import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import {
  PORTAL_CODE_REGEX,
  computeBookingGstSummary,
  ensureBookingPortalLink,
  ensureCustomerPortalCode,
  ensureHallPortalLink,
  getHotelPropertyEssentials,
  maskIdNumber,
  round2,
} from '../services/guestPortalService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Errors } from '../utils/errors.js';

const router = Router();

// Protect all guest portal endpoints against indexing & stale caching
router.use((_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  next();
});

function formatVoucherFromBooking(b: {
  id: string;
  bookingNumber: number;
  voucherNumber: number | null;
  arrivalCode: string;
  source: string;
  bookedByName: string;
  bookedByMobile: string;
  bookedByEmail: string;
  bookedByCompany: string;
  arrivalCustomerName: string;
  arrivalCustomerMobile: string;
  address: string;
  instructions: string;
  printoutRemarks: string;
  checkInDate: string;
  checkOutDate: string;
  checkInTime: string;
  checkOutTime: string;
  mealPlan: string;
  numberOfPersons: number;
  extraBedRate: number;
  status: string;
  isUnpaid: boolean;
  isUdhaar: boolean;
  totalRoomAmount: number;
  discountAmount: number;
  roomDiscount: number;
  foodDiscount: number;
  otherDiscount: number;
  discountDescription: string;
  paidAmount: number;
  createdAt: Date;
  updatedAt: Date;
  rooms: {
    id: string;
    stayDate: string;
    rateCharged: number;
    actualRate: number;
    roomNumberSnap?: string;
    categoryNameSnap?: string;
    room: { roomNumber: string; roomType: string; categoryName: string };
  }[];
  services: {
    id: string;
    serviceType: string;
    description: string;
    quantity: number;
    unitPrice: number;
    totalAmount: number;
    createdAt: Date;
    room: { roomNumber: string } | null;
  }[];
  payments: {
    id: string;
    amount: number;
    txnType: string;
    isAdvance: boolean;
    notes: string;
    paidAt: Date;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    subtotal: number;
    cgst: number;
    sgst: number;
    discount: number;
    grandTotal: number;
    paidAmount: number;
    isUnpaid: boolean;
    issuedDate: string;
  }[];
}) {
  const gst = computeBookingGstSummary(b);
  const bvNum = b.voucherNumber ?? 0;
  const bvSlug = bvNum > 0 ? `bv${bvNum}` : '';
  const uniqueRooms = Array.from(
    new Map(
      b.rooms.map((r) => {
        const rn = r.roomNumberSnap || r.room.roomNumber;
        const cn = r.categoryNameSnap || r.room.categoryName;
        return [rn, { roomNumber: rn, roomType: r.room.roomType, categoryName: cn }];
      }),
    ).values(),
  );
  const hasBill = b.status === 'CHECKED_IN' || b.status === 'CHECKED_OUT';

  // Group per-room stay rows cleanly (using frozen snapshots so room edits never alter past bills/vouchers)
  const roomRows = b.rooms.map((r) => ({
    id: r.id,
    roomNumber: r.roomNumberSnap || r.room.roomNumber,
    roomType: r.room.roomType,
    categoryName: r.categoryNameSnap || r.room.categoryName,
    stayDate: r.stayDate,
    rateCharged: round2(r.rateCharged),
    baseRateExGst: round2(r.rateCharged / 1.05),
  }));

  return {
    id: b.id,
    kind: 'ROOM' as const,
    voucherNumber: bvNum,
    bvSlug,
    referenceNo: b.arrivalCode,
    bookingNumber: b.bookingNumber,
    source: b.source || 'SELF',
    status: b.status,
    isCurrent: b.status === 'CHECKED_IN',
    hasBill,
    guestName: b.arrivalCustomerName || b.bookedByName,
    bookedByName: b.bookedByName,
    mobile: b.arrivalCustomerMobile || b.bookedByMobile,
    email: b.bookedByEmail,
    company: b.bookedByCompany,
    address: b.address,
    checkInDate: b.checkInDate,
    checkOutDate: b.checkOutDate,
    checkInTime: b.checkInTime,
    checkOutTime: b.checkOutTime,
    mealPlan: b.mealPlan,
    numberOfPersons: b.numberOfPersons,
    instructions: b.instructions,
    printoutRemarks: b.printoutRemarks,
    bookedAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
    rooms: uniqueRooms,
    roomStays: roomRows,
    extraBedRate: round2(b.extraBedRate),
    totalAmount: gst.grandTotal,
    paidAmount: gst.paidAmount,
    balancePayable: gst.netPayable,
    extraPaid: gst.extraPaid,
    isUnpaid: b.isUnpaid,
    isUdhaar: b.isUdhaar,
    discountDescription: b.discountDescription,
    gst,
    services: hasBill
      ? {
          food: b.services
            .filter((s) => s.serviceType === 'FOOD')
            .map((s) => ({
              id: s.id,
              description: s.description,
              quantity: s.quantity,
              unitPrice: round2(s.unitPrice),
              totalAmount: round2(s.totalAmount),
              baseAmount: round2(s.totalAmount / 1.05),
              roomNumber: s.room?.roomNumber || '',
              createdAt: s.createdAt.toISOString(),
            })),
          misc: b.services
            .filter((s) => s.serviceType !== 'FOOD')
            .map((s) => ({
              id: s.id,
              description: s.description,
              quantity: s.quantity,
              unitPrice: round2(s.unitPrice),
              totalAmount: round2(s.totalAmount),
              roomNumber: s.room?.roomNumber || '',
              createdAt: s.createdAt.toISOString(),
            })),
        }
      : { food: [], misc: [] },
    payments: b.payments.map((p) => ({
      id: p.id,
      amount: round2(p.amount),
      txnType: p.txnType,
      isAdvance: p.isAdvance,
      notes: p.notes,
      paidAt: p.paidAt.toISOString(),
    })),
    invoice: b.invoices[0] ?? null,
  };
}

function formatVoucherFromHall(hb: {
  id: string;
  voucherNumber: number | null;
  functionDate: string;
  shift: string;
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
  status: string;
  paidAmount: number;
  isUnpaid: boolean;
  isUdhaar: boolean;
  createdAt: Date;
  updatedAt: Date;
  hall: { name: string; hallType: string };
  payments: {
    id: string;
    amount: number;
    txnType: string;
    isAdvance: boolean;
    notes: string;
    paidAt: Date;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    subtotal: number;
    cgst: number;
    sgst: number;
    discount: number;
    grandTotal: number;
    paidAmount: number;
    isUnpaid: boolean;
    issuedDate: string;
  }[];
}) {
  const bvNum = hb.voucherNumber ?? 0;
  const bvSlug = bvNum > 0 ? `bv${bvNum}` : '';
  const total = round2(hb.minGuaranteedAmount);
  const paid = round2(hb.paidAmount);
  const balance = round2(Math.max(0, total - paid));
  const extraPaid = round2(Math.max(0, paid - total));
  const hasBill = hb.status === 'CHECKED_IN' || hb.status === 'CHECKED_OUT' || hb.invoices.length > 0;

  return {
    id: hb.id,
    kind: 'HALL' as const,
    voucherNumber: bvNum,
    bvSlug,
    referenceNo: `HALL-${hb.id.slice(-6).toUpperCase()}`,
    source: 'BANQUET',
    status: hb.status,
    isCurrent: hb.status === 'CHECKED_IN',
    hasBill,
    guestName: hb.customerName,
    bookedByName: hb.customerName,
    mobile: hb.customerMobile,
    email: hb.customerEmail,
    company: hb.company,
    address: hb.address,
    checkInDate: hb.functionDate,
    checkOutDate: hb.functionDate,
    checkInTime: hb.startTime,
    checkOutTime: hb.endTime,
    shift: hb.shift,
    typeOfFunction: hb.typeOfFunction,
    hallName: hb.hall.name,
    hallType: hb.hall.hallType,
    instructions: hb.instructions,
    printoutRemarks: hb.printoutRemarks,
    bookedAt: hb.createdAt.toISOString(),
    updatedAt: hb.updatedAt.toISOString(),
    totalAmount: total,
    paidAmount: paid,
    balancePayable: balance,
    extraPaid,
    isUnpaid: hb.isUnpaid,
    isUdhaar: hb.isUdhaar,
    payments: hb.payments.map((p) => ({
      id: p.id,
      amount: round2(p.amount),
      txnType: p.txnType,
      isAdvance: p.isAdvance,
      notes: p.notes,
      paidAt: p.paidAt.toISOString(),
    })),
    invoice: hb.invoices[0] ?? null,
  };
}

// --- Staff Authenticated Helpers (create/retrieve links to share on WhatsApp) ---
router.post(
  '/staff/ensure/customer/:customerId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const customerId = String(req.params.customerId);
    const cust = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, fullName: true, mobileNumber: true },
    });
    if (!cust) throw Errors.notFound('Customer not found');
    const portalCode = await ensureCustomerPortalCode(prisma, customerId);
    res.json({
      portalCode,
      portalPath: `/guest/${portalCode}`,
      guestName: cust.fullName,
      phone: cust.mobileNumber,
    });
  }),
);

router.post(
  '/staff/ensure/booking/:bookingId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const link = await ensureBookingPortalLink(prisma, String(req.params.bookingId));
    if (!link) throw Errors.notFound('Booking not found');
    const b = await prisma.booking.findUnique({
      where: { id: String(req.params.bookingId) },
      select: {
        arrivalCustomerName: true,
        bookedByName: true,
        arrivalCustomerMobile: true,
        bookedByMobile: true,
      },
    });
    res.json({
      ...link,
      portalPath: `/guest/${link.portalCode}`,
      voucherPath: `/guest/${link.portalCode}/${link.bvSlug}`,
      guestName: b?.arrivalCustomerName || b?.bookedByName || 'Guest',
      phone: b?.arrivalCustomerMobile || b?.bookedByMobile || '',
    });
  }),
);

router.post(
  '/staff/ensure/hall/:hallBookingId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const link = await ensureHallPortalLink(prisma, String(req.params.hallBookingId));
    if (!link) throw Errors.notFound('Hall booking not found');
    const hb = await prisma.hallBooking.findUnique({
      where: { id: String(req.params.hallBookingId) },
      select: { customerName: true, customerMobile: true },
    });
    res.json({
      ...link,
      portalPath: `/guest/${link.portalCode}`,
      voucherPath: `/guest/${link.portalCode}/${link.bvSlug}`,
      guestName: hb?.customerName || 'Guest',
      phone: hb?.customerMobile || '',
    });
  }),
);

// --- Public Guest Portal ERP (keyed strictly by random portalCode — never phone/ID) ---
router.get(
  '/:portalCode',
  asyncHandler(async (req, res) => {
    const portalCode = String(req.params.portalCode).trim();
    if (!PORTAL_CODE_REGEX.test(portalCode)) {
      throw Errors.notFound('Guest portal not found');
    }

    const customer = await prisma.customer.findUnique({
      where: { portalCode },
      include: {
        bookings: {
          include: {
            rooms: { include: { room: true }, orderBy: { stayDate: 'asc' } },
            services: { include: { room: true }, orderBy: { createdAt: 'asc' } },
            payments: { orderBy: { paidAt: 'desc' } },
            invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
          orderBy: { createdAt: 'desc' },
        },
        hallBookings: {
          include: {
            hall: true,
            payments: { orderBy: { paidAt: 'desc' } },
            invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!customer) throw Errors.notFound('Guest portal not found');

    // Backfill any voucherNumber missing lazily so every link always resolves to /bvN
    for (const b of customer.bookings) {
      if (!b.voucherNumber) {
        const resLink = await ensureBookingPortalLink(prisma, b.id);
        if (resLink) b.voucherNumber = resLink.voucherNumber;
      }
    }
    for (const hb of customer.hallBookings) {
      if (!hb.voucherNumber) {
        const resLink = await ensureHallPortalLink(prisma, hb.id);
        if (resLink) hb.voucherNumber = resLink.voucherNumber;
      }
    }

    const roomVouchers = customer.bookings.map(formatVoucherFromBooking);
    const hallVouchers = customer.hallBookings.map(formatVoucherFromHall);

    // Order: Active Checked-In first → Upcoming Booked → Past/Completed (newest first)
    const rankStatus = (s: string) => {
      if (s === 'CHECKED_IN') return 0;
      if (s === 'BOOKED') return 1;
      if (s === 'CHECKED_OUT') return 2;
      return 3;
    };

    const allVouchers = [...roomVouchers, ...hallVouchers].sort((a, b) => {
      const sr = rankStatus(a.status) - rankStatus(b.status);
      if (sr !== 0) return sr;
      return new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime();
    });

    const bills = allVouchers.filter((v) => v.hasBill);
    const property = await getHotelPropertyEssentials();

    const totalStays = roomVouchers.filter((v) => v.status === 'CHECKED_OUT' || v.status === 'CHECKED_IN').length;
    const totalEvents = hallVouchers.filter((v) => v.status !== 'CANCELLED').length;
    const prevBal = round2(customer.previousBalance || 0);

    // Strictly omit raw ID scans (idFrontUrl/idBackUrl) and full ID numbers for security
    const maskedId = maskIdNumber(customer.idNo);
    const hasIdOnFile = Boolean(customer.idFrontUrl || (customer.idNo && !/^(na|n\/a|-+)$/i.test(customer.idNo.trim())));

    res.json({
      profile: {
        portalCode: customer.portalCode,
        fullName: customer.fullName,
        company: customer.company,
        mobileNumber: customer.mobileNumber,
        email: customer.email,
        address: customer.address,
        state: customer.state,
        nationality: customer.nationality,
        gender: customer.gender,
        dob: customer.dob,
        idType: customer.idType,
        idMasked: maskedId,
        idVerified: hasIdOnFile,
        facePhotoUrl: customer.facePhotoUrl || '',
        previousBalance: prevBal,
        udhaarDue: prevBal < 0 ? round2(Math.abs(prevBal)) : 0,
        advanceCredit: prevBal > 0 ? prevBal : 0,
        memberSince: customer.createdAt.toISOString(),
        totalStays,
        totalEvents,
        totalVouchers: allVouchers.length,
      },
      vouchers: allVouchers,
      bills,
      property,
    });
  }),
);

// --- Standalone Individual Booking Voucher (/guest/:portalCode/bv1, bv2, ...) ---
router.get(
  '/:portalCode/voucher/:bvSlug',
  asyncHandler(async (req, res) => {
    const portalCode = String(req.params.portalCode).trim();
    const bvSlug = String(req.params.bvSlug).trim().toLowerCase();
    if (!PORTAL_CODE_REGEX.test(portalCode)) {
      throw Errors.notFound('Voucher not found');
    }
    const bvMatch = bvSlug.match(/^bv(\d+)$/);
    if (!bvMatch) {
      throw Errors.notFound('Invalid voucher code');
    }
    const voucherNumber = Number(bvMatch[1]);
    if (!Number.isInteger(voucherNumber) || voucherNumber <= 0) {
      throw Errors.notFound('Invalid voucher code');
    }

    const customer = await prisma.customer.findUnique({
      where: { portalCode },
      select: {
        id: true,
        portalCode: true,
        fullName: true,
        mobileNumber: true,
        email: true,
        company: true,
        address: true,
        facePhotoUrl: true,
        previousBalance: true,
      },
    });
    if (!customer) throw Errors.notFound('Voucher not found');

    const [roomBooking, hallBooking, property] = await Promise.all([
      prisma.booking.findFirst({
        where: { customerId: customer.id, voucherNumber },
        include: {
          rooms: { include: { room: true }, orderBy: { stayDate: 'asc' } },
          services: { include: { room: true }, orderBy: { createdAt: 'asc' } },
          payments: { orderBy: { paidAt: 'desc' } },
          invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      prisma.hallBooking.findFirst({
        where: { customerId: customer.id, voucherNumber },
        include: {
          hall: true,
          payments: { orderBy: { paidAt: 'desc' } },
          invoices: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      getHotelPropertyEssentials(),
    ]);

    const voucher = roomBooking
      ? formatVoucherFromBooking(roomBooking)
      : hallBooking
        ? formatVoucherFromHall(hallBooking)
        : null;

    if (!voucher) throw Errors.notFound('Voucher not found');

    res.json({
      profile: {
        portalCode: customer.portalCode,
        fullName: customer.fullName,
        mobileNumber: customer.mobileNumber,
        email: customer.email,
        company: customer.company,
        address: customer.address,
        facePhotoUrl: customer.facePhotoUrl || '',
        previousBalance: round2(customer.previousBalance || 0),
      },
      voucher,
      property,
    });
  }),
);

export default router;
