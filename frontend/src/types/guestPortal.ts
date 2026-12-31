export interface GuestProfile {
  portalCode: string;
  fullName: string;
  company: string;
  mobileNumber: string;
  email: string;
  address: string;
  state?: string;
  nationality?: string;
  gender?: string;
  dob?: string;
  idType?: string;
  idMasked?: string;
  idVerified?: boolean;
  facePhotoUrl: string;
  previousBalance: number;
  udhaarDue?: number;
  advanceCredit?: number;
  memberSince?: string;
  totalStays?: number;
  totalEvents?: number;
  totalVouchers?: number;
}

export interface GuestGstSummary {
  roomGross: number;
  roomBaseExGst: number;
  roomCgst: number;
  roomSgst: number;
  foodTotal: number;
  foodBaseExGst: number;
  foodCgst: number;
  foodSgst: number;
  miscTotal: number;
  discountAmount: number;
  roomDiscount: number;
  foodDiscount: number;
  otherDiscount: number;
  totalCgst: number;
  totalSgst: number;
  grandTotal: number;
  paidAmount: number;
  netPayable: number;
  extraPaid: number;
}

export interface GuestVoucherPayment {
  id: string;
  amount: number;
  txnType: string;
  isAdvance: boolean;
  notes: string;
  paidAt: string;
}

export interface GuestVoucherInvoice {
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
}

export interface GuestVoucher {
  id: string;
  kind: 'ROOM' | 'HALL';
  voucherNumber: number;
  bvSlug: string;
  referenceNo: string;
  bookingNumber?: number;
  source: string;
  status: string;
  isCurrent: boolean;
  hasBill: boolean;
  guestName: string;
  bookedByName: string;
  mobile: string;
  email: string;
  company: string;
  address: string;
  checkInDate: string;
  checkOutDate: string;
  checkInTime: string;
  checkOutTime: string;
  mealPlan?: string;
  numberOfPersons?: number;
  shift?: string;
  typeOfFunction?: string;
  hallName?: string;
  hallType?: string;
  instructions: string;
  printoutRemarks: string;
  bookedAt: string;
  updatedAt: string;
  rooms?: { roomNumber: string; roomType: string; categoryName: string }[];
  roomStays?: {
    id: string;
    roomNumber: string;
    roomType: string;
    categoryName: string;
    stayDate: string;
    rateCharged: number;
    baseRateExGst: number;
  }[];
  extraBedRate?: number;
  totalAmount: number;
  paidAmount: number;
  balancePayable: number;
  extraPaid: number;
  isUnpaid: boolean;
  isUdhaar: boolean;
  discountDescription?: string;
  gst?: GuestGstSummary;
  services?: {
    food: {
      id: string;
      description: string;
      quantity: number;
      unitPrice: number;
      totalAmount: number;
      baseAmount: number;
      roomNumber: string;
      createdAt: string;
    }[];
    misc: {
      id: string;
      description: string;
      quantity: number;
      unitPrice: number;
      totalAmount: number;
      roomNumber: string;
      createdAt: string;
    }[];
  };
  payments: GuestVoucherPayment[];
  invoice: GuestVoucherInvoice | null;
}

export interface HotelPropertyInfo {
  hotelName: string;
  address: string;
  shortAddress: string;
  phones: string[];
  primaryPhone: string;
  email: string;
  ownerEmail: string;
  checkInOutTime: string;
  hotelImageUrl?: string;
  lobbyImageUrl?: string;
  paymentQrUrl: string | null;
  mapsUrl: string;
  onlineBookingUrl: string;
  whatsappCatalogUrl: string;
  whatsappNumber: string;
  policies: string[];
  distances: { label: string; dist: string }[];
}

export interface GuestPortalResponse {
  profile: GuestProfile;
  vouchers: GuestVoucher[];
  bills: GuestVoucher[];
  property: HotelPropertyInfo;
}

export interface GuestSingleVoucherResponse {
  profile: GuestProfile;
  voucher: GuestVoucher;
  property: HotelPropertyInfo;
}

export function fmtInr(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function fmtDate(iso: string | undefined): string {
  if (!iso) return '--';
  const clean = iso.slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some((x) => !x)) return iso;
  const [y, m, d] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[m - 1] ?? ''}, ${y}`;
}

export function fmtDateTime(iso: string | undefined): string {
  if (!iso) return '--';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const datePart = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const timePart = dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

export function addOneDayIso(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export function getMealPlanLabel(code?: string): string {
  switch ((code || '').toUpperCase()) {
    case 'CP':
      return 'Room with Breakfast (CP)';
    case 'MAP':
      return 'Breakfast & Dinner (MAP)';
    case 'AP':
      return 'All Meals (AP)';
    default:
      return 'Room Only (EP)';
  }
}

export function getShiftLabel(shift?: string): string {
  if (shift === 'FIRST') return 'Morning Shift';
  if (shift === 'SECOND') return 'Afternoon / Evening Shift';
  if (shift === 'THIRD') return 'Night Shift';
  return shift || 'Scheduled Shift';
}

export function getStatusMeta(status: string): {
  label: string;
  badgeClass: string;
  accentColor: string;
} {
  switch (status) {
    case 'CHECKED_IN':
      return {
        label: 'Checked In',
        badgeClass: 'bg-[#E8F3EC] text-[#1F4D36] border-[#B7D6C2]',
        accentColor: '#1F4D36',
      };
    case 'BOOKED':
      return {
        label: 'Confirmed',
        badgeClass: 'bg-[#FAF0E1] text-[#7A4E2D] border-[#E3C9A6]',
        accentColor: '#9A6B3F',
      };
    case 'CHECKED_OUT':
      return {
        label: 'Completed',
        badgeClass: 'bg-[#F0ECE5] text-[#4E453D] border-[#D7CFC2]',
        accentColor: '#6A5F55',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        badgeClass: 'bg-[#FBEAEA] text-[#8C2D2D] border-[#E5BABA]',
        accentColor: '#8C2D2D',
      };
    default:
      return {
        label: status.replace(/_/g, ' '),
        badgeClass: 'bg-[#F0ECE5] text-[#4E453D] border-[#D7CFC2]',
        accentColor: '#6A5F55',
      };
  }
}

export function numberToWordsIndian(num: number): string {
  const n = Math.round(Math.max(0, num));
  if (n === 0) return 'Zero';
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (x: number) =>
    x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`;
  const threeDigits = (x: number) => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? `${ones[h]} Hundred${rem ? ' ' : ''}` : ''}${rem ? twoDigits(rem) : ''}`;
  };
  let rem = n;
  const parts: string[] = [];
  const crore = Math.floor(rem / 10000000);
  if (crore) {
    parts.push(`${twoDigits(crore)} Crore`);
    rem %= 10000000;
  }
  const lakh = Math.floor(rem / 100000);
  if (lakh) {
    parts.push(`${twoDigits(lakh)} Lakh`);
    rem %= 100000;
  }
  const thousand = Math.floor(rem / 1000);
  if (thousand) {
    parts.push(`${twoDigits(thousand)} Thousand`);
    rem %= 1000;
  }
  if (rem) parts.push(threeDigits(rem));
  return parts.join(' ').trim();
}

export function fmtDateParts(iso: string | undefined): {
  day: string;
  monthYear: string;
  weekday: string;
} {
  if (!iso) return { day: '--', monthYear: '', weekday: '' };
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return { day: iso, monthYear: '', weekday: '' };
  const dt = new Date(Date.UTC(y, m - 1, d));
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return {
    day: String(d).padStart(2, '0'),
    monthYear: `${months[m - 1] ?? ''} ${y}`,
    weekday: weekdays[dt.getUTCDay()] ?? '',
  };
}

export function getNightsCount(checkInIso: string, checkOutIso: string): number {
  const [y1, m1, d1] = checkInIso.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = checkOutIso.slice(0, 10).split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 1;
  const diff = Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / (1000 * 60 * 60 * 24),
  );
  return Math.max(1, diff);
}

export function getStayCountdown(
  checkInIso: string,
  checkOutIso: string,
  status: string,
): { label: string; tone: 'active' | 'upcoming' | 'past' | 'cancelled' } {
  if (status === 'CANCELLED') return { label: 'Cancelled', tone: 'cancelled' };
  if (status === 'CHECKED_IN') return { label: 'Currently Checked In', tone: 'active' };
  if (status === 'CHECKED_OUT') return { label: 'Stay Completed', tone: 'past' };
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [y0, m0, d0] = nowIst.split('-').map(Number);
  const [y1, m1, d1] = checkInIso.slice(0, 10).split('-').map(Number);
  if (!y1 || !m1 || !d1) return { label: 'Confirmed', tone: 'upcoming' };
  const days = Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y0, m0 - 1, d0)) / 86400000);
  if (days === 0) return { label: 'Check-In Today', tone: 'active' };
  if (days === 1) return { label: 'Check-In Tomorrow', tone: 'upcoming' };
  if (days > 1) return { label: `Check-In in ${days} days`, tone: 'upcoming' };
  if (checkOutIso >= nowIst) return { label: 'Arrival Scheduled', tone: 'upcoming' };
  return { label: 'Scheduled Stay', tone: 'past' };
}

function parseTime12Or24(raw: string | undefined, fallbackHour: number): { hour: number; minute: number } {
  const s = (raw || '').trim().toUpperCase();
  const m12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (m12) {
    let h = Number(m12[1]);
    const min = Number(m12[2]);
    const ap = m12[3];
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    return { hour: Math.min(23, Math.max(0, h)), minute: Math.min(59, Math.max(0, min)) };
  }
  const m24 = s.match(/^(\d{1,2}):(\d{2})/);
  if (m24) {
    return {
      hour: Math.min(23, Math.max(0, Number(m24[1]))),
      minute: Math.min(59, Math.max(0, Number(m24[2]))),
    };
  }
  return { hour: fallbackHour, minute: 0 };
}

/** Converts an IST wall-clock date + time string to Google/ICS UTC stamp `YYYYMMDDTHHMMSSZ` */
function istToUtcCompact(isoDate: string, timeStr: string | undefined, fallbackHour: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const { hour, minute } = parseTime12Or24(timeStr, fallbackHour);
  const utcMs = Date.UTC(y || 2027, (m || 1) - 1, d || 1, hour, minute, 0) - 5.5 * 60 * 60 * 1000;
  return new Date(utcMs).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function buildCalendarEventMeta(voucher: GuestVoucher, property: HotelPropertyInfo) {
  const isRoom = voucher.kind === 'ROOM';
  const startUtc = istToUtcCompact(voucher.checkInDate, voucher.checkInTime, isRoom ? 12 : 10);
  const endDate = isRoom && voucher.checkOutDate >= voucher.checkInDate
    ? voucher.checkOutDate
    : voucher.checkInDate;
  let endUtc = istToUtcCompact(endDate, voucher.checkOutTime, isRoom ? 12 : 22);
  if (endUtc <= startUtc) {
    endUtc = istToUtcCompact(addOneDayIso(endDate), voucher.checkOutTime, isRoom ? 12 : 12);
  }
  const roomDesc = isRoom
    ? voucher.rooms && voucher.rooms.length > 0
      ? `Room ${voucher.rooms.map((r) => r.roomNumber).join(', ')}`
      : 'Room Stay'
    : `${voucher.hallName || 'Banquet Hall'} (${voucher.typeOfFunction || 'Event'})`;
  const title = isRoom
    ? `Stay at ${property.hotelName} — ${roomDesc}`
    : `${voucher.typeOfFunction || 'Event'} at ${property.hotelName}`;
  const voucherUrl =
    typeof window !== 'undefined' && voucher.bvSlug
      ? `${window.location.origin}${window.location.pathname.split('/bv')[0]}/${voucher.bvSlug}`
      : '';
  const detailsLines = [
    `Confirmation Ref: ${voucher.referenceNo}${voucher.bvSlug ? ` (${voucher.bvSlug.toUpperCase()})` : ''}`,
    `Guest: ${voucher.guestName}`,
    isRoom
      ? `Check-In: ${fmtDate(voucher.checkInDate)} (${voucher.checkInTime || '12:00 PM'})`
      : `Event Date: ${fmtDate(voucher.checkInDate)} (${getShiftLabel(voucher.shift)})`,
    isRoom
      ? `Check-Out: ${fmtDate(voucher.checkOutDate)} (${voucher.checkOutTime || '12:00 PM'})`
      : `Timing: ${voucher.checkInTime} – ${voucher.checkOutTime}`,
    `Total: ₹${fmtInr(voucher.totalAmount)} | Paid: ₹${fmtInr(voucher.paidAmount)}`,
    `Reception: ${property.phones.join(' / ')}`,
    voucherUrl ? `Voucher: ${voucherUrl}` : '',
  ].filter(Boolean);
  return {
    title,
    startUtc,
    endUtc,
    location: `${property.hotelName}, ${property.shortAddress}`,
    details: detailsLines.join('\n'),
  };
}

export function buildGoogleCalendarUrl(voucher: GuestVoucher, property: HotelPropertyInfo): string {
  const ev = buildCalendarEventMeta(voucher, property);
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${ev.startUtc}/${ev.endUtc}`,
    details: ev.details,
    location: ev.location,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export function downloadVoucherIcs(voucher: GuestVoucher, property: HotelPropertyInfo): void {
  const ev = buildCalendarEventMeta(voucher, property);
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const uid = `${voucher.referenceNo}-${voucher.kind}@moteldivine.in`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Motel Divine International//Guest Portal//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${ev.startUtc}`,
    `DTEND:${ev.endUtc}`,
    `SUMMARY:${esc(ev.title)}`,
    `LOCATION:${esc(ev.location)}`,
    `DESCRIPTION:${esc(ev.details)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `MotelDivine-${voucher.referenceNo}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
