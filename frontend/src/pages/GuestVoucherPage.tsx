import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Moon,
  Navigation,
  Phone,
  PlayCircle,
  Printer,
  ReceiptText,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import AddToCalendarButton from '../components/AddToCalendarButton';
import { apiFetch, getSocketUrl } from '../services/apiClient';
import {
  type GuestSingleVoucherResponse,
  addOneDayIso,
  fmtDate,
  fmtDateParts,
  fmtDateTime,
  fmtInr,
  getMealPlanLabel,
  getNightsCount,
  getShiftLabel,
  getStayCountdown,
} from '../types/guestPortal';

const HOTEL_LAT = 29.8639964;
const HOTEL_LNG = 77.8899396;
// z=17 shows both Motel Divine International AND Roorkee Bus Stand clearly in one satellite frame on phones
const SATELLITE_EMBED_URL = `https://maps.google.com/maps?q=${HOTEL_LAT},${HOTEL_LNG}&ll=${HOTEL_LAT},${HOTEL_LNG}&t=k&z=17&output=embed`;
const SATELLITE_LINK_URL = `https://www.google.com/maps/@?api=1&map_action=map&center=${HOTEL_LAT},${HOTEL_LNG}&zoom=17&basemap=satellite`;
const YOUTUBE_EMBED_URL = 'https://www.youtube-nocookie.com/embed/sFuSYQAnQ5Q?rel=0';
const YOUTUBE_WATCH_URL = 'https://youtu.be/sFuSYQAnQ5Q';

function getRadissonStatusBadge(status: string): { label: string; cls: string } {
  switch (status) {
    case 'CHECKED_IN':
      return {
        label: 'Checked In',
        cls: 'bg-[#E6F4EE] text-[#0F6E4B] border-[#B2DEC8]',
      };
    case 'BOOKED':
      return {
        label: 'Confirmed',
        cls: 'bg-[#E8F1FA] text-[#004A80] border-[#B7D4EE]',
      };
    case 'CHECKED_OUT':
      return {
        label: 'Completed',
        cls: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        cls: 'bg-[#FEECEC] text-[#991B1B] border-[#F5BDBD]',
      };
    default:
      return {
        label: status.replace(/_/g, ' '),
        cls: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
      };
  }
}

export default function GuestVoucherPage() {
  const { portalCode = '', bvSlug = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<GuestSingleVoucherResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow, noarchive';
    document.head.appendChild(robots);
    return () => {
      robots.remove();
    };
  }, []);

  const loadVoucher = useCallback(
    async (quiet = false) => {
      if (!portalCode || !bvSlug) return;
      if (!quiet) setLoading(true);
      try {
        const res = await apiFetch<GuestSingleVoucherResponse>(
          `/api/guest-portal/${encodeURIComponent(portalCode)}/voucher/${encodeURIComponent(bvSlug)}`,
        );
        setData(res);
        setError('');
        document.title = `Confirmation ${res.voucher.referenceNo} — Motel Divine International`;
      } catch (err) {
        if (!quiet) {
          setError(err instanceof Error ? err.message : 'Booking voucher not found.');
        }
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [portalCode, bvSlug],
  );

  useEffect(() => {
    void loadVoucher(false);
  }, [loadVoucher]);

  useEffect(() => {
    if (!portalCode) return;
    const socket = io(getSocketUrl(), {
      auth: { scope: 'guest-portal', portalCode },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socket.on('guest-portal:updated', () => {
      void loadVoucher(true);
    });
    return () => {
      socket.disconnect();
    };
  }, [portalCode, loadVoucher]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-3xl space-y-4">
          <div className="h-16 rounded-lg bg-[#F1F5F9] animate-pulse" />
          <div className="h-52 rounded-lg bg-[#F1F5F9] animate-pulse" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-24 rounded-lg bg-[#F1F5F9] animate-pulse" />
            <div className="h-24 rounded-lg bg-[#F1F5F9] animate-pulse" />
          </div>
          <div className="h-36 rounded-lg bg-[#F1F5F9] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <img
          src="/motel-divine-crest.png"
          alt="Motel Divine"
          className="h-12 w-12 mb-3 object-contain"
        />
        <h1 className="text-xl font-bold text-[#002B49]">Booking Voucher Not Found</h1>
        <p className="mt-1.5 max-w-xs text-xs text-[#64748B]">
          {error || 'Please verify your confirmation link or reach our front desk.'}
        </p>
        <a
          href="tel:+919319621542"
          className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#002B49] px-5 py-2.5 text-xs font-semibold text-white"
        >
          <Phone className="w-3.5 h-3.5" /> Call Reception (9319621542)
        </a>
      </div>
    );
  }

  const { voucher, property } = data;
  const isRoom = voucher.kind === 'ROOM';
  const statusBadge = getRadissonStatusBadge(voucher.status);
  const countdown = getStayCountdown(voucher.checkInDate, voucher.checkOutDate, voucher.status);
  const inParts = fmtDateParts(voucher.checkInDate);
  const outParts = fmtDateParts(voucher.checkOutDate);
  const nights = getNightsCount(voucher.checkInDate, voucher.checkOutDate);
  const heroPhoto = property.hotelImageUrl || '/motel-divine-exterior.webp';
  const lobbyPhoto = property.lobbyImageUrl || '/motel-divine-lobby.webp';

  const roomSummaryRows = (() => {
    if (!isRoom || !voucher.roomStays || voucher.roomStays.length === 0) return [];
    const grouped = new Map<
      string,
      {
        categoryName: string;
        roomNumber: string;
        startDate: string;
        endDate: string;
        ratePerDay: number;
        nightsCount: number;
      }
    >();
    for (const rs of voucher.roomStays) {
      const key = `${rs.roomNumber}__${rs.rateCharged}`;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, {
          categoryName: rs.categoryName || rs.roomType,
          roomNumber: rs.roomNumber,
          startDate: rs.stayDate,
          endDate: addOneDayIso(rs.stayDate),
          ratePerDay: rs.rateCharged,
          nightsCount: 1,
        });
      } else {
        existing.nightsCount += 1;
        if (rs.stayDate < existing.startDate) existing.startDate = rs.stayDate;
        const nextEnd = addOneDayIso(rs.stayDate);
        if (nextEnd > existing.endDate) existing.endDate = nextEnd;
      }
    }
    return Array.from(grouped.values());
  })();

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F4F6F9] text-[#0F172A] flex flex-col print:bg-white">
      {/* Compact Single-Row Mobile Navbar (never wraps into tall multi-line bar) */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between gap-2 px-3 sm:px-5">
          <button
            type="button"
            onClick={() => navigate(`/guest/${portalCode}`)}
            className="inline-flex h-9 items-center gap-1.5 text-xs font-semibold text-[#002B49] hover:text-[#0077B6] cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Profile</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Compact icon on phones, full button on desktop */}
            <div className="sm:hidden">
              <AddToCalendarButton voucher={voucher} property={property} variant="icon" />
            </div>
            <div className="hidden sm:block">
              <AddToCalendarButton voucher={voucher} property={property} variant="outline" />
            </div>

            {voucher.hasBill && (
              <button
                type="button"
                onClick={() => navigate(`/guest/${portalCode}?tab=bills&bill=${voucher.id}`)}
                aria-label={voucher.isCurrent ? 'Live Bill' : 'View Bill'}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 sm:px-3 text-xs font-semibold text-[#002B49] hover:bg-[#F1F5F9] cursor-pointer shrink-0"
              >
                <ReceiptText className="h-3.5 w-3.5 text-[#0F6E4B] shrink-0" />
                <span>{voucher.isCurrent ? 'Bill' : 'Bill'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print Voucher"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#002B49] px-2.5 sm:px-3.5 text-xs font-semibold text-white hover:bg-[#003D66] cursor-pointer shrink-0"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Print</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main White Radisson Blu-Style Hotel Confirmation Sheet */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-0 py-0 sm:px-4 sm:py-6 print:p-0 print:max-w-none">
        <article className="bg-white sm:rounded-xl sm:border sm:border-[#D6DCE5] sm:shadow-[0_2px_18px_rgba(0,43,73,0.06)] overflow-hidden print:border-0 print:shadow-none print:rounded-none">
          {/* Signature Radisson Deep Navy Top Rule */}
          <div className="h-1.5 w-full bg-[#002B49]" />

          {/* Corporate Stationery Letterhead + Confirmation Number */}
          <div className="px-5 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/motel-divine-crest.png"
                alt="Motel Divine Crest"
                className="h-11 w-11 shrink-0 object-contain"
                width={44}
                height={44}
              />
              <div className="min-w-0">
                <img
                  src="/motel-divine-wordmark.png"
                  alt="Motel Divine International"
                  className="h-6 sm:h-7 w-auto max-w-[230px] object-contain object-left"
                />
                <p className="mt-1 text-[11px] text-[#64748B] leading-snug">
                  48, Civil Lines, Opp. Bus Stand, Near IIT Roorkee-247667, Uttarakhand
                </p>
              </div>
            </div>

            <div className="sm:text-right border-t border-[#E2E8F0] pt-3 sm:border-t-0 sm:pt-0 shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748B]">
                Confirmation Number
              </div>
              <div className="mt-0.5 font-mono text-lg sm:text-xl font-extrabold tracking-tight text-[#002B49]">
                {voucher.referenceNo}
              </div>
              <div className="mt-1.5 flex sm:justify-end items-center gap-1.5 flex-wrap">
                {voucher.bvSlug && (
                  <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#002B49]">
                    {voucher.bvSlug.toUpperCase()}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusBadge.cls}`}
                >
                  {voucher.status !== 'CANCELLED' && <CheckCircle2 className="h-3 w-3" />}
                  {statusBadge.label}
                </span>
              </div>
            </div>
          </div>

          {/* Real Hotel Exterior Hero Photograph Banner (LCP priority) */}
          <div className="relative h-44 sm:h-60 w-full overflow-hidden bg-[#002B49]">
            <img
              src={heroPhoto}
              alt="Motel Divine International Roorkee Exterior"
              fetchPriority="high"
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#001D33]/85 via-[#001D33]/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 sm:px-8 sm:py-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 text-white">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/80">
                  {isRoom ? 'Official Room Reservation Voucher' : 'Official Banquet & Event Voucher'}
                </div>
                <h1 className="mt-0.5 text-lg sm:text-2xl font-bold tracking-tight leading-tight">
                  {isRoom
                    ? `We look forward to welcoming you, ${voucher.guestName}`
                    : `${voucher.typeOfFunction || 'Event'} Confirmation`}
                </h1>
              </div>
              <a
                href={property.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="no-print inline-flex w-fit items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#002B49] hover:bg-white transition"
              >
                <MapPin className="h-3.5 w-3.5 text-[#0077B6]" />
                <span>Directions</span>
              </a>
            </div>
          </div>

          <div className="px-5 py-6 sm:px-8 space-y-6">
            {/* Iconic Radisson Blu Stay Timeline Card */}
            <section className="print-avoid-break rounded-xl border border-[#D6DCE5] bg-white overflow-hidden">
              {isRoom ? (
                <div className="grid grid-cols-1 sm:grid-cols-11 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
                  {/* Check-In */}
                  <div className="sm:col-span-4 p-4 sm:p-5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                      Check-In
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#002B49] tabular-nums leading-none">
                        {inParts.day}
                      </span>
                      <div className="leading-tight">
                        <div className="text-xs font-bold text-[#0F172A]">{inParts.monthYear}</div>
                        <div className="text-[11px] text-[#64748B]">{inParts.weekday}</div>
                      </div>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#002B49]">
                      <Clock className="h-3.5 w-3.5 text-[#0077B6]" />
                      {voucher.checkInTime || '12:00 PM'}
                    </div>
                  </div>

                  {/* Nights / Smart Status */}
                  <div className="sm:col-span-3 bg-[#F8FAFC] p-4 flex sm:flex-col items-center justify-between sm:justify-center gap-1 text-center">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#002B49]">
                      <Moon className="h-3.5 w-3.5 text-[#0077B6]" />
                      <span>
                        {nights} {nights === 1 ? 'Night' : 'Nights'}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        countdown.tone === 'active'
                          ? 'bg-[#E6F4EE] text-[#0F6E4B]'
                          : countdown.tone === 'upcoming'
                            ? 'bg-[#E8F1FA] text-[#004A80]'
                            : countdown.tone === 'cancelled'
                              ? 'bg-[#FEECEC] text-[#991B1B]'
                              : 'bg-[#E2E8F0] text-[#334155]'
                      }`}
                    >
                      {countdown.label}
                    </span>
                  </div>

                  {/* Check-Out */}
                  <div className="sm:col-span-4 p-4 sm:p-5 sm:text-right">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                      Check-Out
                    </div>
                    <div className="mt-1.5 flex sm:justify-end items-baseline gap-2.5">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#002B49] tabular-nums leading-none">
                        {outParts.day}
                      </span>
                      <div className="leading-tight text-left">
                        <div className="text-xs font-bold text-[#0F172A]">{outParts.monthYear}</div>
                        <div className="text-[11px] text-[#64748B]">{outParts.weekday}</div>
                      </div>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#002B49]">
                      <Clock className="h-3.5 w-3.5 text-[#0077B6]" />
                      {voucher.checkOutTime || '12:00 PM'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
                  <div className="p-4 sm:p-5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                      Event Date
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="text-3xl font-extrabold text-[#002B49] tabular-nums leading-none">
                        {inParts.day}
                      </span>
                      <div className="leading-tight">
                        <div className="text-xs font-bold text-[#0F172A]">{inParts.monthYear}</div>
                        <div className="text-[11px] text-[#64748B]">{inParts.weekday}</div>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 bg-[#F8FAFC]">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                      Venue &amp; Event
                    </div>
                    <div className="mt-1.5 text-sm font-bold text-[#002B49]">{voucher.hallName}</div>
                    <div className="text-[11px] text-[#475569]">{voucher.typeOfFunction || 'Banquet Event'}</div>
                  </div>
                  <div className="p-4 sm:p-5">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                      Shift &amp; Timing
                    </div>
                    <div className="mt-1.5 text-sm font-bold text-[#002B49]">
                      {getShiftLabel(voucher.shift)}
                    </div>
                    <div className="text-[11px] text-[#475569] tabular-nums">
                      {voucher.checkInTime} – {voucher.checkOutTime}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Guest & Booking Information Grid */}
            <section className="print-avoid-break">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#002B49] border-b border-[#002B49] pb-1.5 mb-3">
                Guest &amp; Reservation Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 text-xs">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Primary Guest
                  </div>
                  <div className="mt-0.5 font-bold text-[#0F172A]">{voucher.guestName}</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Contact Number
                  </div>
                  <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
                    {voucher.mobile || '--'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Booking Source
                  </div>
                  <div className="mt-0.5 font-semibold text-[#0F172A]">{voucher.source}</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Booking Date
                  </div>
                  <div className="mt-0.5 font-medium text-[#0F172A] tabular-nums">
                    {fmtDate(voucher.bookedAt)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    {isRoom ? 'Meal Plan' : 'Function Type'}
                  </div>
                  <div className="mt-0.5 font-semibold text-[#0F172A]">
                    {isRoom ? getMealPlanLabel(voucher.mealPlan) : voucher.typeOfFunction || 'Event'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    {isRoom ? 'Guests / Occupancy' : 'Venue Type'}
                  </div>
                  <div className="mt-0.5 font-semibold text-[#0F172A]">
                    {isRoom
                      ? `${voucher.numberOfPersons || 1} Guest${(voucher.numberOfPersons || 1) > 1 ? 's' : ''}`
                      : voucher.hallType || 'Banquet Hall'}
                  </div>
                </div>
                {voucher.email && (
                  <div className="sm:col-span-2 lg:col-span-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Email Address
                    </div>
                    <div className="mt-0.5 truncate text-[#0F172A]">{voucher.email}</div>
                  </div>
                )}
                {voucher.company && (
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Company
                    </div>
                    <div className="mt-0.5 text-[#0F172A]">{voucher.company}</div>
                  </div>
                )}
                {voucher.address && (
                  <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-[#F1F5F9]">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Guest Address
                    </div>
                    <div className="mt-0.5 text-[#334155] leading-relaxed">{voucher.address}</div>
                  </div>
                )}
              </div>
            </section>

            {/* Rate & Room Table (Stacked Cards on Phone, Table on Desktop — Zero Horizontal Overflow) */}
            <section className="print-avoid-break">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#002B49] border-b border-[#002B49] pb-1.5 mb-3">
                {isRoom ? 'Room & Rate Summary' : 'Venue & Charges Summary'}
              </h2>

              {/* Mobile Stacked Cards */}
              <div className="sm:hidden space-y-2.5">
                {isRoom ? (
                  roomSummaryRows.length > 0 ? (
                    roomSummaryRows.map((row) => (
                      <div
                        key={`m-${row.roomNumber}-${row.startDate}`}
                        className="rounded-lg border border-[#D6DCE5] bg-white p-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#002B49] leading-snug">
                            {row.categoryName}
                          </div>
                          <div className="text-[11px] font-semibold text-[#475569] mt-0.5">
                            Room {row.roomNumber} · {row.nightsCount} {row.nightsCount === 1 ? 'Night' : 'Nights'}
                          </div>
                          <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                            {fmtDate(row.startDate)} → {fmtDate(row.endDate)}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-[10px] uppercase text-[#64748B] font-semibold">Rate / Night</div>
                          <div className="text-sm font-extrabold text-[#002B49]">
                            ₹{fmtInr(row.ratePerDay)}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-lg border border-[#D6DCE5] bg-white p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#002B49]">Reserved Room</div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {fmtDate(voucher.checkInDate)} → {fmtDate(voucher.checkOutDate)} ({nights}N)
                        </div>
                      </div>
                      <div className="text-sm font-extrabold text-[#002B49] tabular-nums">
                        ₹{fmtInr(voucher.totalAmount)}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="rounded-lg border border-[#D6DCE5] bg-white p-3.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#002B49]">{voucher.hallName}</div>
                      <div className="text-[11px] text-[#64748B]">{voucher.typeOfFunction}</div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">
                        {fmtDate(voucher.checkInDate)} · {getShiftLabel(voucher.shift)}
                      </div>
                    </div>
                    <div className="text-sm font-extrabold text-[#002B49] tabular-nums">
                      ₹{fmtInr(voucher.totalAmount)}
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop / Print Table */}
              <div className="hidden sm:block print:block overflow-x-auto rounded-lg border border-[#D6DCE5]">
                {isRoom ? (
                  <table className="w-full text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#D6DCE5] text-[#475569]">
                      <tr>
                        <th className="px-4 py-2.5 text-left font-bold uppercase text-[10px] tracking-wider">
                          Room Category
                        </th>
                        <th className="px-4 py-2.5 text-left font-bold uppercase text-[10px] tracking-wider">
                          Stay Dates
                        </th>
                        <th className="px-4 py-2.5 text-center font-bold uppercase text-[10px] tracking-wider">
                          Nights
                        </th>
                        <th className="px-4 py-2.5 text-right font-bold uppercase text-[10px] tracking-wider">
                          Rate / Night
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
                      {roomSummaryRows.length > 0 ? (
                        roomSummaryRows.map((row) => (
                          <tr key={`${row.roomNumber}-${row.startDate}`} className="bg-white">
                            <td className="px-4 py-3">
                              <div className="font-bold text-[#002B49]">{row.categoryName}</div>
                              <div className="text-[11px] text-[#64748B]">Room {row.roomNumber}</div>
                            </td>
                            <td className="px-4 py-3 text-[#334155]">
                              {fmtDate(row.startDate)} → {fmtDate(row.endDate)}
                            </td>
                            <td className="px-4 py-3 text-center font-semibold text-[#0F172A]">
                              {row.nightsCount}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-[#0F172A]">
                              ₹{fmtInr(row.ratePerDay)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr className="bg-white">
                          <td className="px-4 py-3 font-bold text-[#002B49]">Reserved Room</td>
                          <td className="px-4 py-3 text-[#334155]">
                            {fmtDate(voucher.checkInDate)} → {fmtDate(voucher.checkOutDate)}
                          </td>
                          <td className="px-4 py-3 text-center">{nights}</td>
                          <td className="px-4 py-3 text-right font-bold">
                            ₹{fmtInr(voucher.totalAmount)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#D6DCE5] text-[#475569]">
                      <tr>
                        <th className="px-4 py-2.5 text-left font-bold uppercase text-[10px] tracking-wider">
                          Hall / Venue
                        </th>
                        <th className="px-4 py-2.5 text-left font-bold uppercase text-[10px] tracking-wider">
                          Date &amp; Shift
                        </th>
                        <th className="px-4 py-2.5 text-right font-bold uppercase text-[10px] tracking-wider">
                          Agreed Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums bg-white">
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#002B49]">{voucher.hallName}</div>
                          <div className="text-[11px] text-[#64748B]">{voucher.typeOfFunction}</div>
                        </td>
                        <td className="px-4 py-3 text-[#334155]">
                          {fmtDate(voucher.checkInDate)} · {getShiftLabel(voucher.shift)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-[#0F172A]">
                          ₹{fmtInr(voucher.totalAmount)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>

              {/* Financial Total Summary */}
              <div className="mt-3 rounded-lg border border-[#D6DCE5] bg-[#F8FAFC] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Total {isRoom ? 'Stay Value (Incl. GST)' : 'Booking Value'}
                  </div>
                  <div className="mt-0.5 text-lg font-extrabold text-[#002B49]">
                    ₹{fmtInr(voucher.totalAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Total Paid / Advance
                  </div>
                  <div className="mt-0.5 text-lg font-extrabold text-[#0F6E4B]">
                    ₹{fmtInr(voucher.paidAmount)}
                  </div>
                  {voucher.payments[0] && (
                    <div className="text-[10px] text-[#64748B]">
                      Last: {fmtDateTime(voucher.payments[0].paidAt)} ({voucher.payments[0].txnType})
                    </div>
                  )}
                </div>
                <div className="sm:text-right">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    {voucher.extraPaid > 0 ? 'Advance Credit' : 'Balance Payable'}
                  </div>
                  <div
                    className={`mt-0.5 text-lg font-extrabold ${
                      voucher.balancePayable > 0.01 ? 'text-[#B91C1C]' : 'text-[#0F6E4B]'
                    }`}
                  >
                    ₹{fmtInr(voucher.extraPaid > 0 ? voucher.extraPaid : voucher.balancePayable)}
                  </div>
                </div>
              </div>
            </section>

            {/* Smart Contextual Notice */}
            {voucher.status !== 'CANCELLED' && (
              <section className="no-print rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs">
                  <CalendarCheck2 className="h-4 w-4 shrink-0 mt-0.5 text-[#0077B6]" />
                  <div>
                    <div className="font-bold text-[#002B49]">
                      {voucher.status === 'BOOKED'
                        ? 'Save this stay to your calendar for instant reminders'
                        : voucher.status === 'CHECKED_IN'
                          ? 'Your stay is active — track your live itemized bill anytime'
                          : 'Thank you for choosing Motel Divine International'}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      {voucher.status === 'BOOKED'
                        ? `Check-in starts at ${voucher.checkInTime || '12:00 PM'} on ${fmtDate(voucher.checkInDate)}. Valid Govt. Photo ID required.`
                        : voucher.status === 'CHECKED_IN'
                          ? 'Room service, food orders, and payments update automatically on your portal.'
                          : 'You can view or print your final GST invoice anytime from this link.'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {voucher.status === 'CHECKED_IN' || voucher.status === 'CHECKED_OUT' ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/guest/${portalCode}?tab=bills&bill=${voucher.id}`)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#002B49] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003D66] cursor-pointer"
                    >
                      <ReceiptText className="h-3.5 w-3.5" />
                      {voucher.isCurrent ? 'Open Live Bill' : 'Final GST Bill'}
                    </button>
                  ) : (
                    <AddToCalendarButton voucher={voucher} property={property} variant="solid" />
                  )}
                </div>
              </section>
            )}

            {/* Special Instructions */}
            {(voucher.instructions || voucher.printoutRemarks) && (
              <section className="print-avoid-break rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#002B49] mb-1">
                  Special Requests &amp; Remarks
                </div>
                <p className="text-[#334155] leading-relaxed whitespace-pre-wrap">
                  {[voucher.instructions, voucher.printoutRemarks].filter(Boolean).join('\n')}
                </p>
              </section>
            )}

            {/* Hotel Interior Photo + Essentials + Policies (Lazy Loaded) */}
            <section className="print-avoid-break grid grid-cols-1 md:grid-cols-12 gap-5 pt-2 border-t border-[#E2E8F0]">
              <div className="md:col-span-5 space-y-3">
                <div className="overflow-hidden rounded-lg border border-[#D6DCE5] bg-[#F8FAFC]">
                  <img
                    src={lobbyPhoto}
                    alt="Motel Divine International Reception & Lobby"
                    loading="lazy"
                    decoding="async"
                    width={500}
                    height={281}
                    className="h-40 w-full object-cover object-center"
                  />
                  <div className="px-3 py-2 text-[11px] font-semibold text-[#002B49] bg-white border-t border-[#E2E8F0]">
                    Reception &amp; 24-Hour Front Desk
                  </div>
                </div>
                <div className="text-[11px] space-y-1.5 text-[#334155]">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#0077B6]" />
                    <span>{property.shortAddress}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#0077B6]" />
                    <span className="tabular-nums font-semibold">{property.phones.join(', ')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#0077B6]" />
                    <span>{property.ownerEmail}</span>
                  </div>
                </div>
              </div>

              <div className="md:col-span-7 space-y-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#002B49] mb-2">
                    Important Policies
                  </h2>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed text-[#475569]">
                    {property.policies.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-[#E2E8F0] pt-3">
                  <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#002B49] mb-2">
                    Nearby Distances
                  </h2>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                    {property.distances.map((d) => (
                      <div key={d.label} className="flex justify-between gap-2 border-b border-dotted border-[#E2E8F0] py-0.5">
                        <span className="text-[#64748B]">{d.label}</span>
                        <span className="font-semibold text-[#0F172A] shrink-0">{d.dist}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Exact Satellite Location Map (Shows Hotel + Opposite Roorkee Bus Stand clearly) */}
            <section className="no-print overflow-hidden rounded-xl border border-[#D6DCE5] bg-white">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3">
                <div className="min-w-0">
                  <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#002B49] flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#0077B6] shrink-0" />
                    Exact Satellite Location
                  </h2>
                  <p className="text-[11px] text-[#475569] mt-0.5 leading-snug">
                    <strong>Landmark:</strong> Opposite Roorkee Bus Stand — slightly inside behind the front buildings.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                  <a
                    href={SATELLITE_LINK_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[38px] sm:min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#002B49] hover:bg-[#F1F5F9]"
                  >
                    <ExternalLink className="h-3 w-3 text-[#0077B6] shrink-0" />
                    <span>Satellite View</span>
                  </a>
                  <a
                    href={property.mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[38px] sm:min-h-[34px] items-center justify-center gap-1 rounded-lg bg-[#002B49] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#003D66]"
                  >
                    <Navigation className="h-3 w-3 shrink-0" />
                    <span>Navigate</span>
                  </a>
                </div>
              </div>
              <div className="relative h-72 sm:h-80 w-full bg-[#E2E8F0]">
                <iframe
                  title="Motel Divine International Satellite Location Map"
                  src={SATELLITE_EMBED_URL}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>
              <div className="px-4 py-2 bg-white border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-[11px] text-[#64748B]">
                <span className="tabular-nums">GPS: {HOTEL_LAT.toFixed(6)}, {HOTEL_LNG.toFixed(6)}</span>
                <span>48, Civil Lines, Opp. Roorkee Bus Stand</span>
              </div>
            </section>

            {/* Quick Links & LARGE Mobile-Friendly Payment UPI QR (hidden on print) */}
            <section className="no-print space-y-3 pt-2 border-t border-[#E2E8F0]">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-stretch">
                {property.paymentQrUrl && (
                  <div className="sm:col-span-5 order-first sm:order-last rounded-xl border-2 border-[#CBD5E1] bg-[#F8FAFC] p-4 flex flex-col items-center justify-center text-center">
                    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#002B49] mb-2.5">
                      Scan &amp; Pay via UPI
                    </div>
                    <img
                      src={property.paymentQrUrl}
                      alt="Motel Divine Payment UPI QR"
                      loading="lazy"
                      decoding="async"
                      width={224}
                      height={224}
                      className="w-56 h-56 sm:w-44 sm:h-44 max-w-full rounded-xl border border-[#CBD5E1] bg-white p-2 object-contain shadow-xs"
                    />
                    <div className="mt-2.5 text-[11px] font-medium text-[#475569]">
                      GPay · PhonePe · Paytm · Any UPI App
                    </div>
                  </div>
                )}

                <div className={`${property.paymentQrUrl ? 'sm:col-span-7' : 'sm:col-span-12'} flex flex-col justify-between gap-2`}>
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={property.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[46px] items-center justify-between gap-1.5 rounded-lg border border-[#D6DCE5] bg-white px-3 py-2 text-xs font-semibold text-[#002B49] hover:bg-[#F8FAFC]"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <MapPin className="h-3.5 w-3.5 text-[#0077B6] shrink-0" />
                        <span className="truncate">Google Maps</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
                    </a>
                    <Link
                      to="/motelmenu"
                      className="flex min-h-[46px] items-center justify-between gap-1.5 rounded-lg border border-[#D6DCE5] bg-white px-3 py-2 text-xs font-semibold text-[#002B49] hover:bg-[#F8FAFC]"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <UtensilsCrossed className="h-3.5 w-3.5 text-[#0077B6] shrink-0" />
                        <span className="truncate">Food Menu</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
                    </Link>
                    <a
                      href={property.onlineBookingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[46px] items-center justify-between gap-1.5 rounded-lg border border-[#D6DCE5] bg-white px-3 py-2 text-xs font-semibold text-[#002B49] hover:bg-[#F8FAFC]"
                    >
                      <span className="truncate">Online Booking</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
                    </a>
                    <a
                      href={property.whatsappCatalogUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[46px] items-center justify-between gap-1.5 rounded-lg border border-[#D6DCE5] bg-white px-3 py-2 text-xs font-semibold text-[#002B49] hover:bg-[#F8FAFC]"
                    >
                      <span className="truncate">WA Catalog</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/guest/${portalCode}`)}
                    className="w-full flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#002B49] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#003D66] cursor-pointer"
                  >
                    <User className="h-4 w-4 shrink-0" /> Open My Guest Profile &amp; All Vouchers
                  </button>
                </div>
              </div>
            </section>
          </div>
        </article>
      </main>

      {/* Hotel Video Walkthrough + Exact PMS Footer Line */}
      <section className="no-print mx-auto w-full max-w-4xl px-3 pb-6 sm:px-4">
        <div className="overflow-hidden rounded-xl border border-[#D6DCE5] bg-white shadow-[0_1px_6px_rgba(0,43,73,0.05)]">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PlayCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#002B49]">
                  Hotel Video Tour &amp; Directions
                </h2>
                <p className="text-[11px] text-[#64748B] leading-snug">
                  Video guide to reach Motel Divine International, opposite Roorkee Bus Stand.
                </p>
              </div>
            </div>
            <a
              href={YOUTUBE_WATCH_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full sm:w-auto min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-[11px] font-semibold text-[#002B49] hover:bg-[#F1F5F9] shrink-0"
            >
              <span>Watch on YouTube</span>
              <ExternalLink className="h-3 w-3 text-[#64748B]" />
            </a>
          </div>
          <div className="relative w-full aspect-video bg-[#0F172A]">
            <iframe
              title="Motel Divine International Video Guide"
              src={YOUTUBE_EMBED_URL}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              className="absolute inset-0 h-full w-full border-0"
            />
          </div>
        </div>
      </section>

      <footer className="no-print border-t border-[#E2E8F0] bg-white px-4 py-4 text-center text-[11px] leading-relaxed text-[#64748B]">
        <div>© 2026 Motel Divine International. All rights reserved.</div>
        <div className="mt-0.5">
          Developed by{' '}
          <a
            href="https://wa.me/916204635073"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#002B49] underline-offset-2 hover:underline"
          >
            Abhishek Singh Sahil (+91 6204635073)
          </a>
        </div>
      </footer>
    </div>
  );
}
