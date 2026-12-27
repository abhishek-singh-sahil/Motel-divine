import { prisma } from '../config/prisma.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { enumerateStayDates, todayIsoDate } from '../utils/dates.js';

function getTagText(xml: string, tag: string): string {
  const re = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, 'i');
  const m = xml.match(re);
  return m?.[1]?.trim() ?? '';
}

function getAttr(xml: string, tag: string, attr: string): string {
  const tagRe = new RegExp(`<(?:[\\w-]+:)?${tag}\\b([^>]*)>`, 'i');
  const tagMatch = xml.match(tagRe);
  if (!tagMatch?.[1]) return '';
  const attrRe = new RegExp(`\\b${attr}=["']([^"']*)["']`, 'i');
  const attrMatch = tagMatch[1].match(attrRe);
  return attrMatch?.[1]?.trim() ?? '';
}

export interface ParsedResAvenueBooking {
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
  checkIn: string;
  checkOut: string;
  amount: number;
  payableToHotel: number;
  payStatus: string;
}

export function parseOtaHotelResNotifXml(xml: string): ParsedResAvenueBooking {
  const hotelCode = getTagText(xml, 'hotelcode') || getAttr(xml, 'BasicPropertyInfo', 'HotelCode');
  const username = getTagText(xml, 'UserName');
  const password = getTagText(xml, 'Password');
  const bookingRef =
    getAttr(xml, 'UniqueID', 'ID') || getAttr(xml, 'UniqueID', 'OTA_ID') || `RES-${Date.now()}`;
  const otaId = getAttr(xml, 'UniqueID', 'OTA_ID');
  const resStatus = getAttr(xml, 'OTA_HotelResNotifRQ', 'ResStatus') || 'Commit';
  const channel =
    getTagText(xml, 'CompanyName') ||
    getTagText(xml, 'BookingSource') ||
    getAttr(xml, 'BookingChannel', 'Type') ||
    'ResAvenue';

  const givenName = getTagText(xml, 'GivenName');
  const surname = getTagText(xml, 'Surname');
  const guestName = [givenName, surname].filter(Boolean).join(' ').trim() || 'Guest';

  const phone = getAttr(xml, 'Telephone', 'PhoneNumber') || '';
  const email = getTagText(xml, 'Email') || '';
  const roomType = getAttr(xml, 'RoomDescription', 'Name') || 'AC';
  const checkIn = getAttr(xml, 'TimeSpan', 'Start') || todayIsoDate();
  const checkOut = getAttr(xml, 'TimeSpan', 'End') || checkIn;

  const amountStr =
    getAttr(xml, 'Total', 'TotalBookingAmount') ||
    getAttr(xml, 'Total', 'AmountBeforeTax') ||
    '0';
  const amount = Number(amountStr) || 0;
  const payableToHotel = Number(getTagText(xml, 'PayableToHotel')) || 0;
  const payStatus = getTagText(xml, 'PayStatus') || resStatus;

  return {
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
    checkIn,
    checkOut,
    amount,
    payableToHotel,
    payStatus,
  };
}

export async function processResAvenueWebhook(rawXml: string): Promise<{
  ok: boolean;
  statusCode: number;
  xmlResponse: string;
}> {
  const config = await prisma.resAvenueConfig.upsert({
    where: { id: 'default' },
    create: { id: 'default', enabled: true },
    update: {},
  });

  if (!config.enabled) {
    return {
      ok: false,
      statusCode: 403,
      xmlResponse:
        '<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRS xmlns="http://www.opentravel.org/OTA/2003/05" Version="1.0"><Errors><Error Type="6">ResAvenue integration disabled</Error></Errors></OTA_HotelResNotifRS>',
    };
  }

  const parsed = parseOtaHotelResNotifXml(rawXml);
  const stayDates = enumerateStayDates(parsed.checkIn, parsed.checkOut);

  // Try auto-assigning an available room matching roomType
  const matchingRooms = await prisma.room.findMany({
    where: { status: 'ACTIVE' },
    orderBy: [{ priority: 'asc' }, { roomNumber: 'asc' }],
  });

  const occupied = await prisma.bookingRoom.findMany({
    where: {
      stayDate: { in: stayDates },
      booking: { status: { in: ['BOOKED', 'CHECKED_IN'] } },
    },
    select: { roomId: true },
  });
  const occupiedIds = new Set(occupied.map((o) => o.roomId));

  const preferredRoom =
    matchingRooms.find(
      (r) =>
        !occupiedIds.has(r.id) &&
        (r.roomType.toLowerCase().includes(parsed.roomType.toLowerCase()) ||
          r.categoryName.toLowerCase().includes(parsed.roomType.toLowerCase())),
    ) ?? matchingRooms.find((r) => !occupiedIds.has(r.id));

  let createdBookingId: string | null = null;
  const isCancel = parsed.resStatus.toLowerCase().includes('cancel');

  if (isCancel) {
    await prisma.booking.updateMany({
      where: { resavenueRef: parsed.bookingRef },
      data: { status: 'CANCELLED' },
    });
  } else if (preferredRoom) {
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
        totalRoomAmount: parsed.amount,
        resavenueRef: parsed.bookingRef,
        status: 'BOOKED',
        rooms: {
          create: stayDates.map((stayDate) => ({
            roomId: preferredRoom.id,
            actualRate: preferredRoom.baseRate,
            rateCharged: parsed.amount > 0 ? parsed.amount / stayDates.length : preferredRoom.baseRate,
            stayDate,
          })),
        },
      },
    });
    createdBookingId = booking.id;
  }

  const logEntry = await prisma.resAvenueLog.create({
    data: {
      bookingRef: parsed.bookingRef,
      otaId: parsed.otaId,
      channel: parsed.channel,
      guestName: parsed.guestName,
      phone: parsed.phone,
      email: parsed.email,
      roomType: parsed.roomType,
      checkIn: parsed.checkIn,
      checkOut: parsed.checkOut,
      amount: parsed.amount,
      payableToHotel: parsed.payableToHotel,
      payStatus: parsed.payStatus,
      rawXml,
      bookingId: createdBookingId,
    },
  });

  emitHotelEvent('resavenue:booking', { log: logEntry, bookingId: createdBookingId });
  emitHotelEvent('rooms:updated', { date: parsed.checkIn });

  return {
    ok: true,
    statusCode: 200,
    xmlResponse: `<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRS xmlns="http://www.opentravel.org/OTA/2003/05" Version="1.0"><Success/><HotelReservations><HotelReservation><UniqueID Type="14" ID="${parsed.bookingRef}"/></HotelReservation></HotelReservations></OTA_HotelResNotifRS>`,
  };
}
