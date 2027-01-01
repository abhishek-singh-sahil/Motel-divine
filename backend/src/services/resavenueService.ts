import argon2 from 'argon2';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { sendAutoWhatsAppForBooking } from './autoWhatsAppService.js';
import { enumerateStayDates, todayIsoDate } from '../utils/dates.js';

async function getEffectiveResAvenueConfig() {
  const dbCfg = await prisma.resAvenueConfig.upsert({
    where: { id: 'default' },
    create: { id: 'default', enabled: true },
    update: {},
  });
  return {
    ...dbCfg,
    hotelCode: (env.RESAVENUE_HOTEL_CODE || dbCfg.hotelCode || '').trim(),
    username: (env.RESAVENUE_USERNAME || dbCfg.username || '').trim(),
    outboundUsername: (env.RESAVENUE_USERNAME || dbCfg.outboundUsername || dbCfg.username || '').trim(),
    outboundPassword: (env.RESAVENUE_PASSWORD || dbCfg.outboundPassword || '').trim(),
    inboundPlainPassword: (env.RESAVENUE_PASSWORD || '').trim(),
    ariPushUrl: (env.RESAVENUE_ARI_PUSH_URL || dbCfg.ariPushUrl || '').trim(),
    ratePushUrl: (env.RESAVENUE_RATE_PUSH_URL || dbCfg.ratePushUrl || dbCfg.ariPushUrl || '').trim(),
    outboundAuthHeader: (env.RESAVENUE_OUTBOUND_AUTH_HEADER || dbCfg.outboundAuthHeader || '').trim(),
  };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function redactXmlPassword(xml: string): string {
  return xml.replace(
    /(<(?:[\w-]+:)?Password\b[^>]*>)[\s\S]*?(<\/(?:[\w-]+:)?Password>)/gi,
    '$1***REDACTED***$2',
  );
}

function getTagText(xml: string, tag: string): string {
  const re = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, 'i');
  const m = xml.match(re);
  return decodeXmlEntities(m?.[1]?.trim() ?? '');
}

function getAttr(xml: string, tag: string, attr: string): string {
  const tagRe = new RegExp(`<(?:[\\w-]+:)?${tag}\\b([^>]*)>`, 'i');
  const tagMatch = xml.match(tagRe);
  if (!tagMatch?.[1]) return '';
  const attrRe = new RegExp(`\\b${attr}\\s*=\\s*["']([^"']*)["']`, 'i');
  const attrMatch = tagMatch[1].match(attrRe);
  return decodeXmlEntities(attrMatch?.[1]?.trim() ?? '');
}

function sumGuestCounts(xml: string): number {
  const re = /<(?:[\w-]+:)?GuestCount\b([^>]*)\/?\s*>/gi;
  let total = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const cMatch = m[1].match(/\bCount\s*=\s*["'](\d+)["']/i);
    if (cMatch) total += Number(cMatch[1]) || 0;
  }
  return Math.max(1, total);
}

export interface ParsedResAvenueBooking {
  echoToken: string;
  hotelCode: string;
  username: string;
  password: string;
  bookingRef: string;
  otaId: string;
  resStatus: string;
  channel: string;
  guestName: string;
  phone: string;
  email: string;
  roomType: string;
  roomTypeCode: string;
  numberOfUnits: number;
  ratePlanCode: string;
  ratePlanName: string;
  mealPlanRaw: string;
  guestsCount: number;
  checkIn: string;
  checkOut: string;
  amount: number;
  taxAmount: number;
  payableToHotel: number;
  payStatus: string;
  payAtHotel: string;
}

function cleanPlaceholder(val: string): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return '';
  if (/^(null|undefined|none|n\/?a|-+)$/i.test(trimmed)) return '';
  return trimmed;
}

function cleanIsoDate(val: string, fallback: string): string {
  const raw = (val || '').trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : fallback;
}

function safeNumber(val: string): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function parseOtaHotelResNotifXml(xml: string): ParsedResAvenueBooking {
  const echoToken = getAttr(xml, 'OTA_HotelResNotifRQ', 'EchoToken');
  const hotelCode = getTagText(xml, 'hotelcode') || getAttr(xml, 'BasicPropertyInfo', 'HotelCode');
  const username = getTagText(xml, 'UserName');
  const password = getTagText(xml, 'Password');
  const bookingRef =
    cleanPlaceholder(getAttr(xml, 'UniqueID', 'ID')) ||
    cleanPlaceholder(getAttr(xml, 'UniqueID', 'OTA_ID')) ||
    `RES-${Date.now()}`;
  const otaId = cleanPlaceholder(getAttr(xml, 'UniqueID', 'OTA_ID'));
  const resStatus = cleanPlaceholder(getAttr(xml, 'OTA_HotelResNotifRQ', 'ResStatus')) || 'Commit';
  const channel =
    cleanPlaceholder(getTagText(xml, 'CompanyName')) ||
    cleanPlaceholder(getTagText(xml, 'BookingSource')) ||
    cleanPlaceholder(getAttr(xml, 'BookingChannel', 'Type')) ||
    'ResAvenue';

  const givenName = cleanPlaceholder(getTagText(xml, 'GivenName'));
  const surname = cleanPlaceholder(getTagText(xml, 'Surname'));
  const fullNameFallback = cleanPlaceholder(getTagText(xml, 'Name'));
  const guestName =
    [givenName, surname].filter(Boolean).join(' ').trim() || fullNameFallback || 'Guest';

  const phone = cleanPlaceholder(
    getAttr(xml, 'Telephone', 'PhoneNumber') || getTagText(xml, 'Telephone'),
  );
  const email = cleanPlaceholder(getTagText(xml, 'Email'));
  const roomType = cleanPlaceholder(getAttr(xml, 'RoomDescription', 'Name')) || 'AC';
  const roomTypeCode = cleanPlaceholder(getAttr(xml, 'RoomType', 'RoomTypeCode'));
  const numberOfUnits = Math.max(
    1,
    Math.min(30, Math.floor(safeNumber(getAttr(xml, 'RoomType', 'NumberOfUnits'))) || 1),
  );
  const ratePlanCode = cleanPlaceholder(getAttr(xml, 'RatePlan', 'RatePlanCode'));
  const ratePlanName = cleanPlaceholder(getAttr(xml, 'RatePlan', 'RatePlanName'));
  const mealPlanRaw = cleanPlaceholder(getAttr(xml, 'RatePlan', 'MealPlan'));
  const guestsCount = sumGuestCounts(xml);

  const checkIn = cleanIsoDate(getAttr(xml, 'TimeSpan', 'Start'), todayIsoDate());
  const checkOut = cleanIsoDate(getAttr(xml, 'TimeSpan', 'End'), checkIn);

  const amountStr =
    getAttr(xml, 'Total', 'TotalBookingAmount') ||
    getAttr(xml, 'Total', 'AmountAfterTax') ||
    getAttr(xml, 'Total', 'AmountBeforeTax') ||
    '0';
  const amount = safeNumber(amountStr);
  const taxAmount = safeNumber(getAttr(xml, 'Tax', 'Amount'));
  const payableToHotel = safeNumber(getTagText(xml, 'PayableToHotel'));
  const payStatus = cleanPlaceholder(getTagText(xml, 'PayStatus')) || resStatus;
  const payAtHotel = cleanPlaceholder(getTagText(xml, 'PayAtHotel'));

  return {
    echoToken,
    hotelCode,
    username,
    password,
    bookingRef,
    otaId,
    resStatus,
    channel,
    guestName,
    phone,
    email,
    roomType,
    roomTypeCode,
    numberOfUnits,
    ratePlanCode,
    ratePlanName,
    mealPlanRaw,
    guestsCount,
    checkIn,
    checkOut,
    amount,
    taxAmount,
    payableToHotel,
    payStatus,
    payAtHotel,
  };
}

function buildSuccessXml(echoToken: string, bookingRef: string): string {
  const echoAttr = echoToken ? ` EchoToken="${escapeXml(echoToken)}"` : '';
  return `<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRS xmlns="http://www.opentravel.org/OTA/2003/05"${echoAttr} TimeStamp="${new Date().toISOString()}" Version="1.0"><Success/><HotelReservations><HotelReservation><UniqueID Type="14" ID="${escapeXml(bookingRef)}"/></HotelReservation></HotelReservations></OTA_HotelResNotifRS>`;
}

function buildErrorXml(echoToken: string, errorType: string, message: string): string {
  const echoAttr = echoToken ? ` EchoToken="${escapeXml(echoToken)}"` : '';
  return `<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRS xmlns="http://www.opentravel.org/OTA/2003/05"${echoAttr} TimeStamp="${new Date().toISOString()}" Version="1.0"><Errors><Error Type="${escapeXml(errorType)}">${escapeXml(message)}</Error></Errors></OTA_HotelResNotifRS>`;
}

async function resolveMealPlan(
  ratePlanCode: string,
  ratePlanName: string,
  mealPlanRaw: string,
): Promise<'EP' | 'CP' | 'MAP' | 'AP'> {
  if (ratePlanCode) {
    const mapped = await prisma.resAvenueRatePlanMap.findUnique({ where: { ratePlanCode } });
    if (mapped?.isActive) return mapped.mealPlan;
  }
  const probe = `${mealPlanRaw} ${ratePlanName}`.toUpperCase();
  if (probe.includes('MAP')) return 'MAP';
  if (probe.includes('AP') && !probe.includes('MAP')) return 'AP';
  if (probe.includes('CP') || probe.includes('BREAKFAST')) return 'CP';
  return 'EP';
}

async function resolveCategoryCode(roomTypeCode: string, roomTypeName: string): Promise<string | null> {
  const cats = await prisma.roomCategory.findMany({ where: { isActive: true } });
  const codeTrim = roomTypeCode.trim().toLowerCase();
  const nameTrim = roomTypeName.trim().toLowerCase();

  if (codeTrim) {
    const byResCode = cats.find((c) => c.resavenueRoomTypeCode.trim().toLowerCase() === codeTrim);
    if (byResCode) return byResCode.code;
  }
  if (nameTrim) {
    const byResName = cats.find((c) => c.resavenueRoomName.trim().toLowerCase() === nameTrim);
    if (byResName) return byResName.code;
    const byCodeOrName = cats.find(
      (c) =>
        c.code.toLowerCase() === nameTrim ||
        c.name.toLowerCase() === nameTrim ||
        nameTrim.includes(c.name.toLowerCase()) ||
        c.name.toLowerCase().includes(nameTrim),
    );
    if (byCodeOrName) return byCodeOrName.code;
  }
  return null;
}

export async function processResAvenueWebhook(
  rawXml: string,
  options?: { skipAuth?: boolean },
): Promise<{
  ok: boolean;
  statusCode: number;
  xmlResponse: string;
}> {
  const config = await getEffectiveResAvenueConfig();

  const parsed = parseOtaHotelResNotifXml(rawXml);
  const safeXml = redactXmlPassword(rawXml);

  if (!config.enabled) {
    const responseXml = buildErrorXml(parsed.echoToken, '6', 'ResAvenue integration disabled');
    await prisma.resAvenueLog.create({
      data: {
        bookingRef: parsed.bookingRef,
        otaId: parsed.otaId,
        resStatus: parsed.resStatus,
        echoToken: parsed.echoToken,
        channel: parsed.channel,
        guestName: parsed.guestName,
        phone: parsed.phone,
        email: parsed.email,
        roomType: parsed.roomType,
        roomTypeCode: parsed.roomTypeCode,
        ratePlanCode: parsed.ratePlanCode,
        numberOfUnits: parsed.numberOfUnits,
        checkIn: parsed.checkIn,
        checkOut: parsed.checkOut,
        amount: parsed.amount,
        taxAmount: parsed.taxAmount,
        payableToHotel: parsed.payableToHotel,
        payStatus: parsed.payStatus,
        payAtHotel: parsed.payAtHotel,
        syncStatus: 'DISABLED',
        errorMessage: 'ResAvenue integration is disabled in Settings',
        rawXml: safeXml,
        responseXml,
      },
    });
    return { ok: false, statusCode: 403, xmlResponse: responseXml };
  }

  // Authenticate inbound request against env password or DB hash when configured
  if (!options?.skipAuth && config.verifyInboundAuth && (config.passwordHash || config.inboundPlainPassword)) {
    const codeOk = !config.hotelCode || parsed.hotelCode === config.hotelCode;
    const userOk =
      !config.username || parsed.username.toLowerCase() === config.username.toLowerCase();
    let passOk = false;
    if (parsed.password) {
      if (config.inboundPlainPassword && parsed.password === config.inboundPlainPassword) {
        passOk = true;
      } else if (config.passwordHash) {
        try {
          passOk = await argon2.verify(config.passwordHash, parsed.password);
        } catch {
          passOk = false;
        }
      }
    }
    if (!codeOk || !userOk || !passOk) {
      const responseXml = buildErrorXml(
        parsed.echoToken,
        '4',
        'Authentication failed: invalid hotelcode, username, or password',
      );
      await prisma.resAvenueLog.create({
        data: {
          bookingRef: parsed.bookingRef,
          otaId: parsed.otaId,
          resStatus: parsed.resStatus,
          echoToken: parsed.echoToken,
          channel: parsed.channel,
          guestName: parsed.guestName,
          phone: parsed.phone,
          email: parsed.email,
          roomType: parsed.roomType,
          roomTypeCode: parsed.roomTypeCode,
          ratePlanCode: parsed.ratePlanCode,
          numberOfUnits: parsed.numberOfUnits,
          checkIn: parsed.checkIn,
          checkOut: parsed.checkOut,
          amount: parsed.amount,
          taxAmount: parsed.taxAmount,
          payableToHotel: parsed.payableToHotel,
          payStatus: parsed.payStatus,
          payAtHotel: parsed.payAtHotel,
          syncStatus: 'AUTH_FAILED',
          errorMessage: 'Invalid hotelcode / username / password',
          rawXml: safeXml,
          responseXml,
        },
      });
      return { ok: false, statusCode: 401, xmlResponse: responseXml };
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.checkOut)) {
    const responseXml = buildErrorXml(parsed.echoToken, '3', 'Invalid TimeSpan dates');
    return { ok: false, statusCode: 400, xmlResponse: responseXml };
  }

  const stayDates = enumerateStayDates(parsed.checkIn, parsed.checkOut);
  const statusLower = parsed.resStatus.toLowerCase();
  const isCancel = statusLower.includes('cancel');
  const isModify = statusLower.includes('modify');
  const resolvedMealPlan = await resolveMealPlan(
    parsed.ratePlanCode,
    parsed.ratePlanName,
    parsed.mealPlanRaw,
  );
  const resolvedCatCode = await resolveCategoryCode(parsed.roomTypeCode, parsed.roomType);

  const existingBooking = await prisma.booking.findFirst({
    where: { resavenueRef: parsed.bookingRef },
    include: { rooms: true },
    orderBy: { createdAt: 'desc' },
  });

  let createdBookingId: string | null = existingBooking?.id ?? null;
  let assignedRoomsStr = '';
  let syncStatus = 'SUCCESS';
  let errorMessage = '';
  let responseXml = '';
  let statusCode = 200;
  let syncDates: { start: string; end: string }[] = [{ start: parsed.checkIn, end: parsed.checkOut }];

  if (isCancel) {
    if (existingBooking) {
      await prisma.booking.updateMany({
        where: { resavenueRef: parsed.bookingRef, status: { in: ['BOOKED', 'CHECKED_IN'] } },
        data: { status: 'CANCELLED' },
      });
      syncDates.push({ start: existingBooking.checkInDate, end: existingBooking.checkOutDate });
    }
    responseXml = buildSuccessXml(parsed.echoToken, parsed.bookingRef);
  } else if (!isModify && existingBooking && existingBooking.status !== 'CANCELLED') {
    // Idempotent duplicate Commit delivery from ResAvenue retry queue
    syncStatus = 'DUPLICATE_IGNORED';
    responseXml = buildSuccessXml(parsed.echoToken, parsed.bookingRef);
  } else {
    // Commit or Modify -> allocate exact numberOfUnits in matching DB category across ALL stayDates
    const allActiveRooms = await prisma.room.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ onlineStatus: 'desc' }, { priority: 'asc' }, { roomNumber: 'asc' }],
    });

    // Checkout-day turnover rule: BookingRoom.stayDate holds [checkIn, checkOut),
    // so the room is automatically available for a new ResAvenue booking on checkOutDate!
    const excludeBookingId = isModify && existingBooking ? existingBooking.id : undefined;

    const occupied = await prisma.bookingRoom.findMany({
      where: {
        stayDate: { in: stayDates },
        booking: {
          status: { in: ['BOOKED', 'CHECKED_IN'] },
          ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        },
      },
      select: { roomId: true },
    });
    const occupiedIds = new Set(occupied.map((o) => o.roomId));

    const availableAll = allActiveRooms
      .filter((r) => !occupiedIds.has(r.id))
      // Ensure strictly sequential room allocation (ONLINE first, then priority asc, then natural numeric roomNumber asc)
      .sort((a, b) => {
        const onlineDiff = (b.onlineStatus === 'ONLINE' ? 1 : 0) - (a.onlineStatus === 'ONLINE' ? 1 : 0);
        if (onlineDiff !== 0) return onlineDiff;
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true, sensitivity: 'base' });
      });
    const roomTypeLower = parsed.roomType.toLowerCase();

    const categoryMatches = availableAll.filter((r) => {
      if (resolvedCatCode && r.roomType.toLowerCase() === resolvedCatCode.toLowerCase()) return true;
      return (
        r.roomType.toLowerCase() === roomTypeLower ||
        r.categoryName.toLowerCase().includes(roomTypeLower) ||
        roomTypeLower.includes(r.categoryName.toLowerCase())
      );
    });

    const chosenRooms = categoryMatches.slice(0, parsed.numberOfUnits);

    if (chosenRooms.length < parsed.numberOfUnits) {
      syncStatus = 'NO_AVAILABILITY';
      errorMessage = `Requested ${parsed.numberOfUnits} room(s) of "${parsed.roomType}"${parsed.roomTypeCode ? ` (code ${parsed.roomTypeCode})` : ''}, found only ${chosenRooms.length} available for ${parsed.checkIn} to ${parsed.checkOut}.`;
      responseXml = buildErrorXml(parsed.echoToken, '1', errorMessage);
      statusCode = 409;
    } else {
      assignedRoomsStr = chosenRooms.map((r) => r.roomNumber).join(', ');
      const perRoomNightRate =
        parsed.amount > 0
          ? Number((parsed.amount / (stayDates.length * chosenRooms.length)).toFixed(2))
          : 0;

      if (isModify && existingBooking) {
        syncDates.push({ start: existingBooking.checkInDate, end: existingBooking.checkOutDate });
        const updated = await prisma.$transaction(async (tx) => {
          await tx.bookingRoom.deleteMany({ where: { bookingId: existingBooking.id } });
          return tx.booking.update({
            where: { id: existingBooking.id },
            data: {
              bookedByName: parsed.guestName,
              bookedByMobile: parsed.phone,
              bookedByEmail: parsed.email,
              arrivalCustomerName: parsed.guestName,
              arrivalCustomerMobile: parsed.phone,
              checkInDate: parsed.checkIn,
              checkOutDate: parsed.checkOut,
              mealPlan: resolvedMealPlan,
              numberOfPersons: parsed.guestsCount,
              totalRoomAmount: parsed.amount,
              instructions: `ResAvenue Modify | ${parsed.payStatus} | Payable: ₹${parsed.payableToHotel} | PayAtHotel: ${parsed.payAtHotel || 'NA'}`,
              rooms: {
                create: chosenRooms.flatMap((room) =>
                  stayDates.map((stayDate) => ({
                    roomId: room.id,
                    roomNumberSnap: room.roomNumber,
                    categoryNameSnap: room.categoryName,
                    actualRate: room.baseRate,
                    rateCharged: perRoomNightRate || room.baseRate,
                    stayDate,
                  })),
                ),
              },
            },
          });
        });
        createdBookingId = updated.id;
      } else {
        const arrivalCode = `RES-${parsed.bookingRef}-${Date.now().toString().slice(-4)}`;
        const booking = await prisma.booking.create({
          data: {
            arrivalCode,
            source: parsed.channel.toUpperCase(),
            bookedByName: parsed.guestName,
            bookedByMobile: parsed.phone,
            bookedByEmail: parsed.email,
            arrivalCustomerName: parsed.guestName,
            arrivalCustomerMobile: parsed.phone,
            checkInDate: parsed.checkIn,
            checkOutDate: parsed.checkOut,
            mealPlan: resolvedMealPlan,
            numberOfPersons: parsed.guestsCount,
            totalRoomAmount: parsed.amount,
            instructions: `ResAvenue ${parsed.resStatus} | Ref: ${parsed.bookingRef} | ${parsed.payStatus} | Payable to Hotel: ₹${parsed.payableToHotel} | Tax: ₹${parsed.taxAmount} | PayAtHotel: ${parsed.payAtHotel || 'NA'}`,
            resavenueRef: parsed.bookingRef,
            status: 'BOOKED',
            rooms: {
              create: chosenRooms.flatMap((room) =>
                stayDates.map((stayDate) => ({
                  roomId: room.id,
                  roomNumberSnap: room.roomNumber,
                  categoryNameSnap: room.categoryName,
                  actualRate: room.baseRate,
                  rateCharged: perRoomNightRate || room.baseRate,
                  stayDate,
                })),
              ),
            },
          },
        });
        createdBookingId = booking.id;
      }
      responseXml = buildSuccessXml(parsed.echoToken, parsed.bookingRef);
    }
  }

  const logEntry = await prisma.resAvenueLog.create({
    data: {
      bookingRef: parsed.bookingRef,
      otaId: parsed.otaId,
      resStatus: parsed.resStatus,
      echoToken: parsed.echoToken,
      channel: parsed.channel,
      guestName: parsed.guestName,
      phone: parsed.phone,
      email: parsed.email,
      roomType: parsed.roomType,
      roomTypeCode: parsed.roomTypeCode,
      ratePlanCode: parsed.ratePlanCode,
      numberOfUnits: parsed.numberOfUnits,
      checkIn: parsed.checkIn,
      checkOut: parsed.checkOut,
      amount: parsed.amount,
      taxAmount: parsed.taxAmount,
      payableToHotel: parsed.payableToHotel,
      payStatus: parsed.payStatus,
      payAtHotel: parsed.payAtHotel,
      assignedRooms: assignedRoomsStr,
      syncStatus,
      errorMessage,
      rawXml: safeXml,
      responseXml,
      bookingId: createdBookingId,
    },
  });

  emitHotelEvent('resavenue:booking', { log: logEntry, bookingId: createdBookingId });
  emitHotelEvent('rooms:updated', { date: parsed.checkIn });

  // Immediately push updated room counts back to ResAvenue in background
  if (syncStatus === 'SUCCESS') {
    for (const d of syncDates) {
      triggerResAvenueInventorySync({
        trigger: isCancel ? 'RESAVENUE_CANCEL' : isModify ? 'RESAVENUE_MODIFY' : 'RESAVENUE_COMMIT',
        startDate: d.start,
        endDate: d.end,
        categoryCodes: resolvedCatCode ? [resolvedCatCode] : undefined,
      });
    }
    if (!isCancel && !isModify && createdBookingId) {
      void sendAutoWhatsAppForBooking(createdBookingId, 'BOOKING');
    }
  }

  return { ok: statusCode < 400, statusCode, xmlResponse: responseXml };
}

/**
 * Compute real-time DB availability per (RoomCategory, date) and push OTA_HotelAvailNotifRQ to ResAvenue.
 */
export async function syncResAvenueInventory(options: {
  trigger: string;
  startDate: string;
  endDate: string;
  categoryCodes?: string[];
  force?: boolean;
}): Promise<{ synced: number; status: string }> {
  const config = await getEffectiveResAvenueConfig();

  if (!config.enabled) return { synced: 0, status: 'DISABLED' };
  if (!options.force && !config.autoSyncInventory) return { synced: 0, status: 'AUTO_SYNC_OFF' };

  const start = /^\d{4}-\d{2}-\d{2}$/.test(options.startDate) ? options.startDate : todayIsoDate();
  const end =
    /^\d{4}-\d{2}-\d{2}$/.test(options.endDate) && options.endDate >= start
      ? options.endDate
      : start;
  // Cap to 31 days per push batch to prevent runaway loops
  const stayDates = enumerateStayDates(start, end).slice(0, 31);
  if (stayDates.length === 0) stayDates.push(start);

  const [categories, activeOnlineRooms, bookingRooms] = await Promise.all([
    prisma.roomCategory.findMany({
      where: {
        isActive: true,
        ...(options.categoryCodes?.length ? { code: { in: options.categoryCodes } } : {}),
      },
      orderBy: { code: 'asc' },
    }),
    prisma.room.findMany({
      where: { status: 'ACTIVE', onlineStatus: 'ONLINE' },
      select: { id: true, roomType: true, categoryName: true },
    }),
    prisma.bookingRoom.findMany({
      where: {
        stayDate: { in: stayDates },
        booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
      },
      select: { roomId: true, stayDate: true },
    }),
  ]);

  const occupiedByDate = new Map<string, Set<string>>();
  for (const d of stayDates) occupiedByDate.set(d, new Set());
  for (const br of bookingRooms) {
    occupiedByDate.get(br.stayDate)?.add(br.roomId);
  }

  let availMessagesXml = '';
  const summaryCounts: { code: string; minAvail: number }[] = [];

  for (const cat of categories) {
    const roomsInCat = activeOnlineRooms.filter(
      (r) =>
        r.roomType.toLowerCase() === cat.code.toLowerCase() ||
        r.categoryName.toLowerCase() === cat.name.toLowerCase(),
    );
    const invTypeCode = cat.resavenueRoomTypeCode || cat.code;
    let minAvail = roomsInCat.length;

    for (const d of stayDates) {
      const occ = occupiedByDate.get(d)!;
      const occupiedCount = roomsInCat.filter((r) => occ.has(r.id)).length;
      const available = Math.max(0, roomsInCat.length - occupiedCount);
      if (available < minAvail) minAvail = available;
      // Stop-sell automatically when 0 rooms left (e.g. after Book Inhouse); re-open when > 0
      const restriction = available === 0 ? 'Close' : 'Open';
      availMessagesXml += `<AvailStatusMessage BookingLimit="${available}"><StatusApplicationControl Start="${d}" End="${d}" InvTypeCode="${escapeXml(invTypeCode)}"/><RestrictionStatus Status="${restriction}" Restriction="Master"/></AvailStatusMessage>`;
    }
    summaryCounts.push({ code: cat.code, minAvail });
  }

  const requestXml = `<?xml version="1.0" encoding="UTF-8"?><OTA_HotelAvailNotifRQ xmlns="http://www.opentravel.org/OTA/2003/05" EchoToken="SYNC-${Date.now()}" TimeStamp="${new Date().toISOString()}" Version="1.0"><POS><Source><RequestorID ID="Motel Divine PMS"/><Authentication><UserName>${escapeXml(config.outboundUsername || config.username)}</UserName><Password>${escapeXml(config.outboundPassword ? '***REDACTED***' : '')}</Password><hotelcode>${escapeXml(config.hotelCode)}</hotelcode></Authentication></Source></POS><AvailStatusMessages HotelCode="${escapeXml(config.hotelCode)}">${availMessagesXml}</AvailStatusMessages></OTA_HotelAvailNotifRQ>`;

  const liveXml = config.outboundPassword
    ? requestXml.replace('***REDACTED***', escapeXml(config.outboundPassword))
    : requestXml;

  const firstCat = summaryCounts[0]?.code || 'ALL';
  const minAvailAll = summaryCounts.reduce((acc, s) => acc + s.minAvail, 0);

  if (!config.ariPushUrl.trim()) {
    await prisma.resAvenueSyncLog.create({
      data: {
        trigger: options.trigger,
        syncType: 'AVAILABILITY',
        targetUrl: '',
        startDate: stayDates[0],
        endDate: stayDates[stayDates.length - 1],
        roomCategoryCode: categories.length === 1 ? firstCat : 'ALL',
        availableUnits: minAvailAll,
        requestXml,
        status: 'QUEUED_NO_URL',
        errorMessage: 'Add ResAvenue Outbound ARI Push URL in ResAvenue Settings to send live.',
      },
    });
    return { synced: categories.length * stayDates.length, status: 'QUEUED_NO_URL' };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/xml' };
  if (config.outboundAuthHeader.trim()) {
    headers.Authorization = config.outboundAuthHeader.trim();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const resp = await fetch(config.ariPushUrl.trim(), {
      method: 'POST',
      headers,
      body: liveXml,
      signal: controller.signal,
    });
    const body = (await resp.text()).slice(0, 2000);
    const ok = resp.ok;
    await prisma.$transaction([
      prisma.resAvenueSyncLog.create({
        data: {
          trigger: options.trigger,
          syncType: 'AVAILABILITY',
          targetUrl: config.ariPushUrl.trim(),
          startDate: stayDates[0],
          endDate: stayDates[stayDates.length - 1],
          roomCategoryCode: categories.length === 1 ? firstCat : 'ALL',
          availableUnits: minAvailAll,
          requestXml,
          responseStatus: resp.status,
          responseBody: body,
          status: ok ? 'SENT' : 'FAILED',
          errorMessage: ok ? '' : `HTTP ${resp.status}`,
        },
      }),
      prisma.resAvenueConfig.update({
        where: { id: 'default' },
        data: {
          lastSyncAt: new Date(),
          lastSyncStatus: ok ? 'SENT' : 'FAILED',
          lastSyncError: ok ? '' : `HTTP ${resp.status}: ${body.slice(0, 180)}`,
        },
      }),
    ]);
    emitHotelEvent('resavenue:synced', { trigger: options.trigger, status: ok ? 'SENT' : 'FAILED' });
    return { synced: categories.length * stayDates.length, status: ok ? 'SENT' : 'FAILED' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    await prisma.$transaction([
      prisma.resAvenueSyncLog.create({
        data: {
          trigger: options.trigger,
          syncType: 'AVAILABILITY',
          targetUrl: config.ariPushUrl.trim(),
          startDate: stayDates[0],
          endDate: stayDates[stayDates.length - 1],
          roomCategoryCode: categories.length === 1 ? firstCat : 'ALL',
          availableUnits: minAvailAll,
          requestXml,
          status: 'FAILED',
          errorMessage: msg,
        },
      }),
      prisma.resAvenueConfig.update({
        where: { id: 'default' },
        data: { lastSyncAt: new Date(), lastSyncStatus: 'FAILED', lastSyncError: msg },
      }),
    ]);
    return { synced: 0, status: 'FAILED' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Non-blocking fire-and-forget wrapper so PMS operations never wait on external ResAvenue HTTP calls.
 */
export function triggerResAvenueInventorySync(options: {
  trigger: string;
  startDate?: string;
  endDate?: string;
  categoryCodes?: string[];
}) {
  const start = options.startDate || todayIsoDate();
  const end = options.endDate || start;
  setImmediate(() => {
    void syncResAvenueInventory({
      trigger: options.trigger,
      startDate: start,
      endDate: end,
      categoryCodes: options.categoryCodes,
    }).catch((err) => {
      console.warn('[resavenue-sync]', err instanceof Error ? err.message : err);
    });
  });
}

/**
 * Push real-time room/category rate changes to ResAvenue using standard OTA_HotelRateAmountNotifRQ XML.
 */
export async function syncResAvenueRates(options: {
  trigger: string;
  startDate: string;
  endDate: string;
  categoryCode?: string;
  rateOverride?: number;
  mealPlan?: string;
}): Promise<{ synced: number; status: string }> {
  const config = await getEffectiveResAvenueConfig();
  if (!config.enabled || !config.autoSyncInventory) return { synced: 0, status: 'SKIPPED' };

  const start = /^\d{4}-\d{2}-\d{2}$/.test(options.startDate) ? options.startDate : todayIsoDate();
  const end =
    /^\d{4}-\d{2}-\d{2}$/.test(options.endDate) && options.endDate >= start
      ? options.endDate
      : start;

  const [categories, ratePlans] = await Promise.all([
    prisma.roomCategory.findMany({
      where: {
        isActive: true,
        ...(options.categoryCode ? { code: options.categoryCode.toUpperCase() } : {}),
      },
    }),
    prisma.resAvenueRatePlanMap.findMany({ where: { isActive: true } }),
  ]);

  let messagesXml = '';
  let count = 0;

  for (const cat of categories) {
    const invTypeCode = cat.resavenueRoomTypeCode || cat.code;
    const matchedPlans = options.mealPlan
      ? ratePlans.filter((rp) => rp.mealPlan === options.mealPlan)
      : ratePlans;
    const plansToPush =
      matchedPlans.length > 0
        ? matchedPlans
        : [{ ratePlanCode: 'EP', ratePlanName: 'EP Plan' }];
    const amount = options.rateOverride !== undefined ? options.rateOverride : cat.defaultRate;

    for (const rp of plansToPush) {
      messagesXml += `<RateAmountMessage><StatusApplicationControl Start="${start}" End="${end}" InvTypeCode="${escapeXml(invTypeCode)}" RatePlanCode="${escapeXml(rp.ratePlanCode)}"/><Rates><Rate><BaseByGuestAmts><BaseByGuestAmt AmountAfterTax="${amount.toFixed(2)}" CurrencyCode="INR"/></BaseByGuestAmts></Rate></Rates></RateAmountMessage>`;
      count += 1;
    }
  }

  if (count === 0) return { synced: 0, status: 'NO_CATEGORIES' };

  const requestXml = `<?xml version="1.0" encoding="UTF-8"?><OTA_HotelRateAmountNotifRQ xmlns="http://www.opentravel.org/OTA/2003/05" EchoToken="RATE-${Date.now()}" TimeStamp="${new Date().toISOString()}" Version="1.0"><POS><Source><RequestorID ID="Motel Divine PMS"/><Authentication><UserName>${escapeXml(config.outboundUsername || config.username)}</UserName><Password>${escapeXml(config.outboundPassword ? '***REDACTED***' : '')}</Password><hotelcode>${escapeXml(config.hotelCode)}</hotelcode></Authentication></Source></POS><RateAmountMessages HotelCode="${escapeXml(config.hotelCode)}">${messagesXml}</RateAmountMessages></OTA_HotelRateAmountNotifRQ>`;

  const liveXml = config.outboundPassword
    ? requestXml.replace('***REDACTED***', escapeXml(config.outboundPassword))
    : requestXml;

  if (!config.ratePushUrl.trim()) {
    await prisma.resAvenueSyncLog.create({
      data: {
        trigger: options.trigger,
        syncType: 'RATE',
        targetUrl: '',
        startDate: start,
        endDate: end,
        roomCategoryCode: options.categoryCode || 'ALL',
        availableUnits: 0,
        requestXml,
        status: 'QUEUED_NO_URL',
        errorMessage: 'Waiting for RESAVENUE_RATE_PUSH_URL in server .env.',
      },
    });
    return { synced: count, status: 'QUEUED_NO_URL' };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/xml' };
  if (config.outboundAuthHeader.trim()) {
    headers.Authorization = config.outboundAuthHeader.trim();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const resp = await fetch(config.ratePushUrl.trim(), {
      method: 'POST',
      headers,
      body: liveXml,
      signal: controller.signal,
    });
    const body = (await resp.text()).slice(0, 2000);
    await prisma.resAvenueSyncLog.create({
      data: {
        trigger: options.trigger,
        syncType: 'RATE',
        targetUrl: config.ratePushUrl.trim(),
        startDate: start,
        endDate: end,
        roomCategoryCode: options.categoryCode || 'ALL',
        availableUnits: 0,
        requestXml,
        responseStatus: resp.status,
        responseBody: body,
        status: resp.ok ? 'SENT' : 'FAILED',
        errorMessage: resp.ok ? '' : `HTTP ${resp.status}`,
      },
    });
    emitHotelEvent('resavenue:synced', { trigger: options.trigger, type: 'RATE', status: resp.ok ? 'SENT' : 'FAILED' });
    return { synced: count, status: resp.ok ? 'SENT' : 'FAILED' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    await prisma.resAvenueSyncLog.create({
      data: {
        trigger: options.trigger,
        syncType: 'RATE',
        targetUrl: config.ratePushUrl.trim(),
        startDate: start,
        endDate: end,
        roomCategoryCode: options.categoryCode || 'ALL',
        availableUnits: 0,
        requestXml,
        status: 'FAILED',
        errorMessage: msg,
      },
    });
    return { synced: 0, status: 'FAILED' };
  } finally {
    clearTimeout(timer);
  }
}

export function triggerResAvenueRateSync(options: {
  trigger: string;
  startDate?: string;
  endDate?: string;
  categoryCode?: string;
  rateOverride?: number;
  mealPlan?: string;
}) {
  const start = options.startDate || todayIsoDate();
  const end = options.endDate || start;
  setImmediate(() => {
    void syncResAvenueRates({
      trigger: options.trigger,
      startDate: start,
      endDate: end,
      categoryCode: options.categoryCode,
      rateOverride: options.rateOverride,
      mealPlan: options.mealPlan,
    }).catch((err) => {
      console.warn('[resavenue-rate-sync]', err instanceof Error ? err.message : err);
    });
  });
}
