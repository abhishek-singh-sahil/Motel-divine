import crypto from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { emitGuestPortalEvent } from '../realtime/socketServer.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

// Unambiguous Base57 alphabet (excludes 0, O, I, l, 1 to avoid typos in WhatsApp links)
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const PORTAL_CODE_LEN = 10;

export const PORTAL_CODE_REGEX = /^[A-Za-z0-9]{8,20}$/;

export function generatePortalCode(length = PORTAL_CODE_LEN): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return out;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function maskIdNumber(raw: string | null | undefined): string {
  const s = (raw || '').trim();
  if (!s || /^(na|n\/a|-+|null)$/i.test(s)) return '';
  if (s.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(8, s.length - 4))}${s.slice(-4)}`;
}

export function maskPhoneNumber(raw: string | null | undefined): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return digits;
  return `${'•'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

/**
 * Ensures a Customer has a permanent, unique, unguessable portalCode.
 * Safe to call inside or outside a Prisma transaction.
 */
export async function ensureCustomerPortalCode(
  db: DbClient,
  customerId: string,
): Promise<string> {
  const existing = await db.customer.findUnique({
    where: { id: customerId },
    select: { portalCode: true },
  });
  if (existing?.portalCode) return existing.portalCode;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = generatePortalCode();
    try {
      const updated = await db.customer.update({
        where: { id: customerId },
        data: { portalCode: candidate },
        select: { portalCode: true },
      });
      if (updated.portalCode) return updated.portalCode;
    } catch {
      // Unique collision — retry with a fresh code
    }
  }
  throw new Error('Could not generate unique guest portal code');
}

/**
 * Returns the next sequential booking voucher number (1, 2, 3...) for a given customer,
 * spanning BOTH Room Bookings and Hall Bookings so /guest/:code/bvN never collides.
 */
export async function assignNextVoucherNumber(
  db: DbClient,
  customerId: string,
): Promise<number> {
  const [maxRoom, maxHall] = await Promise.all([
    db.booking.aggregate({
      where: { customerId },
      _max: { voucherNumber: true },
    }),
    db.hallBooking.aggregate({
      where: { customerId },
      _max: { voucherNumber: true },
    }),
  ]);
  const currentMax = Math.max(maxRoom._max.voucherNumber ?? 0, maxHall._max.voucherNumber ?? 0);
  return currentMax + 1;
}

/**
 * Links a Booking to a Customer (creating one if phone exists), ensures portalCode,
 * and assigns a sequential voucherNumber if missing.
 */
export async function ensureBookingPortalLink(
  db: DbClient,
  bookingId: string,
): Promise<{ portalCode: string; voucherNumber: number; bvSlug: string; customerId: string } | null> {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      customerId: true,
      voucherNumber: true,
      arrivalCustomerName: true,
      bookedByName: true,
      arrivalCustomerMobile: true,
      bookedByMobile: true,
      bookedByEmail: true,
      bookedByCompany: true,
      address: true,
      source: true,
    },
  });
  if (!booking) return null;

  let customerId = booking.customerId;
  if (!customerId) {
    const rawPhone = (booking.arrivalCustomerMobile || booking.bookedByMobile || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    const p10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (p10.length >= 7) {
      const matched = await db.customer.findFirst({
        where: {
          OR: [{ mobileNumber: { endsWith: p10 } }, { phoneNumber: { endsWith: p10 } }],
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true },
      });
      if (matched) {
        customerId = matched.id;
      }
    }
    if (!customerId) {
      const created = await db.customer.create({
        data: {
          portalCode: generatePortalCode(),
          fullName: booking.arrivalCustomerName || booking.bookedByName || 'Guest',
          mobileNumber: rawPhone,
          email: booking.bookedByEmail || '',
          company: booking.bookedByCompany || '',
          address: booking.address || '',
          source: booking.source || 'SELF',
        },
        select: { id: true },
      });
      customerId = created.id;
    }
    await db.booking.update({
      where: { id: booking.id },
      data: { customerId },
    });
  }

  const portalCode = await ensureCustomerPortalCode(db, customerId);
  let voucherNumber = booking.voucherNumber;
  if (!voucherNumber) {
    voucherNumber = await assignNextVoucherNumber(db, customerId);
    await db.booking.update({
      where: { id: booking.id },
      data: { voucherNumber },
    });
  }

  return { portalCode, voucherNumber, bvSlug: `bv${voucherNumber}`, customerId };
}

export async function ensureHallPortalLink(
  db: DbClient,
  hallBookingId: string,
): Promise<{ portalCode: string; voucherNumber: number; bvSlug: string; customerId: string } | null> {
  const hb = await db.hallBooking.findUnique({
    where: { id: hallBookingId },
    select: {
      id: true,
      customerId: true,
      voucherNumber: true,
      customerName: true,
      customerMobile: true,
      customerEmail: true,
      company: true,
      address: true,
    },
  });
  if (!hb) return null;

  let customerId = hb.customerId;
  if (!customerId) {
    const rawPhone = (hb.customerMobile || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    const p10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (p10.length >= 7) {
      const matched = await db.customer.findFirst({
        where: {
          OR: [{ mobileNumber: { endsWith: p10 } }, { phoneNumber: { endsWith: p10 } }],
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true },
      });
      if (matched) customerId = matched.id;
    }
    if (!customerId) {
      const created = await db.customer.create({
        data: {
          portalCode: generatePortalCode(),
          fullName: hb.customerName || 'Guest',
          mobileNumber: rawPhone,
          email: hb.customerEmail || '',
          company: hb.company || '',
          address: hb.address || '',
          source: 'HALL',
        },
        select: { id: true },
      });
      customerId = created.id;
    }
    await db.hallBooking.update({
      where: { id: hb.id },
      data: { customerId },
    });
  }

  const portalCode = await ensureCustomerPortalCode(db, customerId);
  let voucherNumber = hb.voucherNumber;
  if (!voucherNumber) {
    voucherNumber = await assignNextVoucherNumber(db, customerId);
    await db.hallBooking.update({
      where: { id: hb.id },
      data: { voucherNumber },
    });
  }

  return { portalCode, voucherNumber, bvSlug: `bv${voucherNumber}`, customerId };
}

/**
 * Exact unified Motel Divine GST breakdown:
 * - Room Rent (+ Extra Bed): 5% GST INCLUSIVE
 * - Food Bills / KOT: 5% GST INCLUSIVE
 * - Misc Bills: 0% GST (No GST)
 */
export function computeBookingGstSummary(booking: {
  totalRoomAmount: number;
  extraBedRate: number;
  discountAmount: number;
  roomDiscount: number;
  foodDiscount: number;
  otherDiscount: number;
  paidAmount: number;
  services: { serviceType: string; totalAmount: number }[];
}) {
  const roomGross = round2(booking.totalRoomAmount + booking.extraBedRate);
  const foodTotal = round2(
    booking.services.filter((s) => s.serviceType === 'FOOD').reduce((sum, s) => sum + s.totalAmount, 0),
  );
  const miscTotal = round2(
    booking.services.filter((s) => s.serviceType !== 'FOOD').reduce((sum, s) => sum + s.totalAmount, 0),
  );

  const allocatedRoomDisc = Math.min(roomGross, booking.roomDiscount || 0);
  const allocatedFoodDisc = Math.min(foodTotal, booking.foodDiscount || 0);
  const allocatedMiscDisc = Math.min(miscTotal, booking.otherDiscount || 0);
  const allocatedSum = allocatedRoomDisc + allocatedFoodDisc + allocatedMiscDisc;

  let roomNet = Math.max(0, roomGross - allocatedRoomDisc);
  let foodNet = Math.max(0, foodTotal - allocatedFoodDisc);
  let miscNet = Math.max(0, miscTotal - allocatedMiscDisc);

  const extraDisc = Math.max(0, (booking.discountAmount || 0) - allocatedSum);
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

  const roomBaseExGst = round2(roomNet / 1.05);
  const roomGstTotal = round2(roomNet - roomBaseExGst);
  const roomCgst = round2(roomGstTotal / 2);
  const roomSgst = round2(roomGstTotal - roomCgst);

  const foodBaseExGst = round2(foodNet / 1.05);
  const foodGstTotal = round2(foodNet - foodBaseExGst);
  const foodCgst = round2(foodGstTotal / 2);
  const foodSgst = round2(foodGstTotal - foodCgst);

  const grandTotal = round2(Math.max(0, roomGross + foodTotal + miscTotal - (booking.discountAmount || 0)));
  const paidAmount = round2(booking.paidAmount || 0);
  const netPayable = round2(Math.max(0, grandTotal - paidAmount));
  const extraPaid = round2(Math.max(0, paidAmount - grandTotal));

  return {
    roomGross,
    roomBaseExGst,
    roomCgst,
    roomSgst,
    foodTotal,
    foodBaseExGst,
    foodCgst,
    foodSgst,
    miscTotal,
    discountAmount: round2(booking.discountAmount || 0),
    roomDiscount: round2(booking.roomDiscount || 0),
    foodDiscount: round2(booking.foodDiscount || 0),
    otherDiscount: round2(booking.otherDiscount || 0),
    totalCgst: round2(roomCgst + foodCgst),
    totalSgst: round2(roomSgst + foodSgst),
    grandTotal,
    paidAmount,
    netPayable,
    extraPaid,
  };
}

/**
 * Fires a tenant-isolated live sync ping strictly to guest-portal:<portalCode>.
 * Triggered automatically from /api mutations whenever a booking, hall booking, or customer updates.
 */
export async function notifyGuestPortalFromApiPath(originalUrl: string): Promise<void> {
  try {
    const cleanPath = originalUrl.split('?')[0];
    const bookingMatch = cleanPath.match(/^\/api\/bookings\/([^/]+)/);
    if (bookingMatch && bookingMatch[1]) {
      const id = bookingMatch[1];
      const b = await prisma.booking.findUnique({
        where: { id },
        select: { customer: { select: { portalCode: true } } },
      });
      if (b?.customer?.portalCode) {
        emitGuestPortalEvent(b.customer.portalCode, 'guest-portal:updated', {
          scope: 'booking',
          at: Date.now(),
        });
      }
      return;
    }
    const hallMatch = cleanPath.match(/^\/api\/halls\/bookings\/([^/]+)/);
    if (hallMatch && hallMatch[1]) {
      const id = hallMatch[1];
      const hb = await prisma.hallBooking.findUnique({
        where: { id },
        select: { customer: { select: { portalCode: true } } },
      });
      if (hb?.customer?.portalCode) {
        emitGuestPortalEvent(hb.customer.portalCode, 'guest-portal:updated', {
          scope: 'hall',
          at: Date.now(),
        });
      }
      return;
    }
    const custMatch = cleanPath.match(/^\/api\/crm\/customers\/([^/]+)/);
    if (custMatch && custMatch[1]) {
      const c = await prisma.customer.findUnique({
        where: { id: custMatch[1] },
        select: { portalCode: true },
      });
      if (c?.portalCode) {
        emitGuestPortalEvent(c.portalCode, 'guest-portal:updated', {
          scope: 'profile',
          at: Date.now(),
        });
      }
    }
  } catch {
    // Non-blocking best-effort live sync
  }
}

export async function getHotelPropertyEssentials() {
  const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const todayDay = dayNames[new Date().getDay()];
  const [settings, todayOffer, defaultOffer] = await Promise.all([
    prisma.propertySetting.findUnique({ where: { id: 'default' } }),
    prisma.dailyOffer.findFirst({ where: { dayOfWeek: todayDay, isActive: true } }),
    prisma.dailyOffer.findFirst({ where: { dayOfWeek: 'DEFAULT', isActive: true } }),
  ]);
  const qr = todayOffer?.paymentQrDataUrl || defaultOffer?.paymentQrDataUrl || '';
  return {
    hotelName: settings?.hotelName || 'Motel Divine International',
    address:
      settings?.address ||
      '48, Civil Lines, Opp. Bus Stand, Near IIT Roorkee-247667, Haridwar, Uttarakhand',
    shortAddress: '48, Civil Lines, Opp. Bus Stand, Near IIT Gate No. 1, Roorkee – 247667, Uttarakhand',
    phones: ['9319621542', '8755597542', '9897519506'],
    primaryPhone: '9319621542',
    email: settings?.email || 'moteldivine@gmail.com',
    ownerEmail: 'amitashg@hotmail.com',
    checkInOutTime: '12:00 Noon',
    hotelImageUrl: '/motel-divine-exterior.webp',
    lobbyImageUrl: '/motel-divine-lobby.webp',
    paymentQrUrl: qr || null,
    mapsUrl: 'https://goo.gl/maps/1k2khCSy8zoQMF368',
    onlineBookingUrl: 'https://www.moteldivine.in/',
    whatsappCatalogUrl: 'https://wa.me/c/917983040066',
    whatsappNumber: '918755597540',
    policies: [
      'Check-in / Check-out time: 12:00 Noon.',
      'Valid government photo ID is mandatory for all guests at check-in.',
      'Cancellation charges are applicable. No-show incurs 100% charges.',
      'For modification or cancellation, call 9319621542 / 8755597542.',
      'A.C. and Geysers do not operate on generator backup power.',
      'Any damage to hotel property is chargeable.',
      'In-house kitchen serves Thalis & Combos starting at ₹150/-.',
      'Half-day room extension is subject to availability.',
    ],
    distances: [
      { label: 'IIT Roorkee (Gate 1)', dist: '100 m' },
      { label: 'Bus Stand', dist: 'Opp. (0 km)' },
      { label: 'Nearest Market', dist: '200 m' },
      { label: 'Hospital', dist: '500 m' },
      { label: 'Railway Station', dist: '2 km' },
      { label: 'Nearest Mall', dist: '2 km' },
      { label: 'Dargah Sharif', dist: '5 km' },
      { label: 'Jolly Grant Airport', dist: '65 km' },
    ],
  };
}
