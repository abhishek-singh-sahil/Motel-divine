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
