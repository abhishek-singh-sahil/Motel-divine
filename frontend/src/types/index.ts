export const BOOKING_SOURCES = [
  'SELF',
  'WHATSAPP',
  'RESAVENUE',
  'SIMPLOTEL',
  'GOIBIBO',
  'MAKEMYTRIP',
  'BOOKING.COM',
  'AGODA',
  'OYO',
  'CLEAR TRIP',
  'YATRA',
  'TRAVEL GURU',
  'TRIP ADVISOR',
  'STAY ZILLA',
  'RED BUS',
  'ROOMS TONIGHT',
  'LITTLE',
  'PAYTM',
  'OTHERS',
] as const;

export const PAYMENT_MODES = [
  'Cash',
  'Pine Labs',
  'GPay',
  'Paytm',
  'Axis EDC',
  'ICICI EDC',
  'SBI EDC',
  'PNB EDC',
  'PhonePe',
  'UPI',
  'BharatQRCode',
  'Cheque',
  'Others',
  'MDI Website',
] as const;

export const ID_TYPES = [
  'ADHAAR CARD',
  'PASSPORT',
  'DRIVING LICENSE',
  'PAN CARD',
  'VOTER ID',
  'RASHAN CARD',
  'ADMIT CARD',
  'OTHERS',
] as const;

export const MEAL_PLANS = [
  { code: 'EP', label: 'E.P - European Plan (Room Only)' },
  { code: 'CP', label: 'C.P - Continental Plan (Room + Breakfast)' },
  { code: 'MAP', label: 'M.A.P - Modified American Plan (Room + Breakfast + Dinner)' },
  { code: 'AP', label: 'A.P - American Plan (All Meals)' },
] as const;

export const DATA_WELL_SEGMENTS = [
  'Google Customer',
  'Mdi Room Customer',
  'Upcoming Mdi Room Customer',
  'Other Staying Mdi Room Customer',
  'Heavens Room Customer',
  'Mdi Bar Customer',
  'Mdi Party Customer',
  'Upcoming Mdi Party Customer',
  'Upcoming Mdi Corporate Customer',
  'Zomato/Swiggy/DotPe Customer',
  'IIT Customer',
  'Packing Customer',
  'Other Hotel Customer',
  'R A H A / Association',
  'College and University',
  'Favourite Food Customer',
  'Bank and Factories',
  'Shopkeepers',
  'AllCustomer',
] as const;

export interface AuthUser {
  id: string;
  userId: string;
  fullName: string;
  email?: string | null;
  role: 'ADMIN' | 'MANAGER' | 'RECEPTION' | 'RESTAURANT' | 'BAR' | 'HOUSEKEEPING';
}

export interface DashboardRoom {
  id: string;
  roomNumber: string;
  floorNo: number;
  roomType: string;
  categoryName: string;
  baseRate: number;
  availability: 'AVAILABLE' | 'BOOKED' | 'CHECKED_IN' | 'DIRTY';
  housekeepingStatus?: string;
  isOverstay?: boolean;
  departingGuest?: {
    bookingId: string;
    guestName: string;
    checkInDate: string;
    checkOutDate: string;
    totalRoomAmount: number;
    paidAmount: number;
    isOverdue: boolean;
  } | null;
  bookingId: string | null;
  arrivalCode: string | null;
  guestName: string | null;
  bookedByName: string | null;
  bookedByMobile: string | null;
  arrivalCustomerMobile: string | null;
  source: string | null;
  isInhouse: boolean;
  checkInDate: string | null;
  checkInTime: string | null;
  checkOutDate: string | null;
  mealPlan: string | null;
  rateCharged: number | null;
  totalRoomAmount: number | null;
  paidAmount: number | null;
  bookingCreatedAt: string | null;
}

export interface DashboardHall {
  id: string;
  name: string;
  rate: number;
  shifts: {
    shift: 'FIRST' | 'SECOND' | 'THIRD';
    booked: boolean;
    dirty?: boolean;
    status?: string | null;
    bookingId: string | null;
    customerName: string | null;
    customerMobile?: string | null;
    typeOfFunction: string | null;
    minGuaranteedAmount?: number | null;
    paidAmount?: number | null;
    startTime?: string | null;
    endTime?: string | null;
  }[];
}
