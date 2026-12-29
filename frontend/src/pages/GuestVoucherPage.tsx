import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  ExternalLink,
  MapPin,
  Phone,
  Printer,
  ReceiptText,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { apiFetch, getSocketUrl } from '../services/apiClient';
import {
  type GuestSingleVoucherResponse,
  addOneDayIso,
  fmtDate,
  fmtDateTime,
  fmtInr,
  getMealPlanLabel,
  getShiftLabel,
  getStatusMeta,
} from '../types/guestPortal';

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
        document.title = `Booking Voucher ${bvSlug.toUpperCase()} — Motel Divine International`;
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

  // Live update this voucher if reception modifies dates, rates, rooms, payments, or checks in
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
      <div className="min-h-screen bg-[#F6F2EB] flex flex-col items-center justify-center p-6">
        <img src="/motel-divine-crest.png" alt="Motel Divine" className="h-12 w-12 mb-3 animate-pulse object-contain" />
        <p className="text-sm font-medium text-[#6A5F55]">Loading booking voucher…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F6F2EB] flex flex-col items-center justify-center p-6 text-center">
        <img src="/motel-divine-crest.png" alt="Motel Divine" className="h-12 w-12 mb-3 object-contain" />
        <h1
          className="text-xl font-bold text-[#1E1915]"
          style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
        >
          Booking Voucher Not Found
        </h1>
        <p className="mt-1.5 max-w-xs text-xs text-[#6A5F55]">
          {error || 'Please check the voucher link or contact reception.'}
        </p>
        <a
          href="tel:+919319621542"
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1E1915] px-5 py-2.5 text-xs font-semibold text-[#FFFDFA]"
        >
          <Phone className="w-3.5 h-3.5" /> Call Reception (9319621542)
        </a>
      </div>
    );
  }

  const { voucher, property } = data;
  const isRoom = voucher.kind === 'ROOM';
  const meta = getStatusMeta(voucher.status);

  // Group consecutive room stays cleanly for crisp table
  const roomSummaryRows = (() => {
    if (!isRoom || !voucher.roomStays || voucher.roomStays.length === 0) return [];
    const grouped = new Map<
      string,
      { categoryName: string; roomNumber: string; startDate: string; endDate: string; ratePerDay: number }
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
        });
      } else {
        if (rs.stayDate < existing.startDate) existing.startDate = rs.stayDate;
        const nextEnd = addOneDayIso(rs.stayDate);
        if (nextEnd > existing.endDate) existing.endDate = nextEnd;
      }
    }
    return Array.from(grouped.values());
  })();

  return (
    <div className="min-h-screen bg-[#F6F2EB] text-[#1E1915] flex flex-col">
      {/* Top Action Strip (hidden on print) */}
      <div className="no-print sticky top-0 z-20 border-b border-[#E5DDD0] bg-[#FFFDFA]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-13 max-w-3xl items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={() => navigate(`/guest/${portalCode}`)}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#1E1915] hover:text-[#7A4E2D] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> My Profile
          </button>
          <div className="flex items-center gap-2">
            {voucher.hasBill && (
              <button
                type="button"
                onClick={() => navigate(`/guest/${portalCode}?tab=bills&bill=${voucher.id}`)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCD3C4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1E1915] hover:bg-[#EFE8DB] cursor-pointer"
              >
                <ReceiptText className="h-3.5 w-3.5 text-[#1F4D36]" /> Bill
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1E1915] px-3.5 py-1.5 text-xs font-semibold text-[#FFFDFA] hover:bg-[#352C25] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          </div>
        </div>
      </div>

      {/* Main Luxury Paper Voucher */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-3 py-5 sm:px-4">
        <article className="overflow-hidden rounded-2xl border border-[#D8CBB8] bg-[#FFFDFA] shadow-[0_2px_12px_rgba(30,25,21,0.06)] print:border print:shadow-none print:rounded-none">
          {/* Ornate Stationery Masthead */}
          <div className="border-b-2 border-[#34251E] bg-[#FAF7F2] px-5 py-6 text-center">
            <div className="flex items-center justify-center gap-2.5">
              <img
                src="/motel-divine-crest.png"
                alt="Motel Divine Crest"
                className="h-10 w-10 object-contain shrink-0"
              />
              <img
                src="/motel-divine-wordmark.png"
                alt="Motel Divine International"
                className="h-7 sm:h-8 w-auto max-w-[230px] object-contain"
              />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[#5C5147]">
              48, Civil Lines, Opp. Bus Stand, Near IIT Roorkee-247667, Haridwar, Uttarakhand
              <br />
              Tel: 9319621542, 8755597542 &nbsp;|&nbsp; Email: moteldivine@gmail.com
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <h1
                className="text-lg font-bold tracking-wide text-[#1E1915]"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                {isRoom ? 'Room Booking Voucher' : 'Banquet & Hall Booking Voucher'}
              </h1>
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}>
                {meta.label}
              </span>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5 text-xs">
            {/* Reference & Guest Details Grid */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2]/60 p-4">
              <div className="flex justify-between sm:block gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                  Booking Reference No.
                </span>
                <span className="font-mono font-bold text-[#1E1915]">
                  {voucher.referenceNo}
                  {voucher.bvSlug ? ` (${voucher.bvSlug.toUpperCase()})` : ''}
                </span>
              </div>
              <div className="flex justify-between sm:block gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                  Source / OTA Details
                </span>
                <span className="font-semibold text-[#1E1915]">{voucher.source}</span>
              </div>
              <div className="flex justify-between sm:block gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                  Guest Name
                </span>
                <span className="font-bold text-[#1E1915]">{voucher.guestName}</span>
              </div>
              <div className="flex justify-between sm:block gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                  Mobile No.
                </span>
                <span className="font-semibold text-[#1E1915] tabular-nums">
                  {voucher.mobile || '--'}
                </span>
              </div>
              {voucher.email && (
                <div className="flex justify-between sm:block gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                    Email
                  </span>
                  <span className="truncate text-[#1E1915]">{voucher.email}</span>
                </div>
              )}
              <div className="flex justify-between sm:block gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                  Booking Date
                </span>
                <span className="font-medium text-[#1E1915] tabular-nums">
                  {fmtDate(voucher.bookedAt)}
                </span>
              </div>
              <div className="flex justify-between sm:block gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                  {isRoom ? 'Plan Type' : 'Type of Function'}
                </span>
                <span className="font-semibold text-[#1E1915]">
                  {isRoom ? getMealPlanLabel(voucher.mealPlan) : voucher.typeOfFunction || 'Event'}
                </span>
              </div>
              {voucher.address && (
                <div className="sm:col-span-2 pt-1 border-t border-[#EAE2D6]">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                    Address
                  </span>
                  <span className="text-[#4E453D]">{voucher.address}</span>
                </div>
              )}
            </section>

            {/* Reservation Table */}
            <section className="overflow-hidden rounded-xl border border-[#D8CBB8]">
              <div className="overflow-x-auto">
                {isRoom ? (
                  <table className="w-full text-xs">
                    <thead className="bg-[#34251E] text-[#F7F3EC]">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-semibold">Room Type</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Check In</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Check Out</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Rate / Day</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE6DA] tabular-nums">
                      {roomSummaryRows.length > 0 ? (
                        roomSummaryRows.map((row) => (
                          <tr key={`${row.roomNumber}-${row.startDate}`}>
                            <td className="px-3 py-3 font-semibold text-[#1E1915]">
                              <div>{row.categoryName}</div>
                              <div className="text-[10px] font-normal text-[#6A5F55]">
                                Room {row.roomNumber}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-[#4E453D]">
                              <div>{fmtDate(row.startDate)}</div>
                              <div className="text-[10px] text-[#8A7E72]">{voucher.checkInTime}</div>
                            </td>
                            <td className="px-3 py-3 text-[#4E453D]">
                              <div>{fmtDate(row.endDate)}</div>
                              <div className="text-[10px] text-[#8A7E72]">{voucher.checkOutTime}</div>
                            </td>
                            <td className="px-3 py-3 text-right font-bold text-[#1E1915]">
                              ₹{fmtInr(row.ratePerDay)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="px-3 py-3 font-semibold">Reserved Room</td>
                          <td className="px-3 py-3">{fmtDate(voucher.checkInDate)}</td>
                          <td className="px-3 py-3">{fmtDate(voucher.checkOutDate)}</td>
                          <td className="px-3 py-3 text-right font-bold">
                            ₹{fmtInr(voucher.totalAmount)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-[#34251E] text-[#F7F3EC]">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-semibold">Hall / Venue</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Function Date</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Shift &amp; Time</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      <tr>
                        <td className="px-3 py-3 font-semibold text-[#1E1915]">
                          {voucher.hallName}
                          <div className="text-[10px] font-normal text-[#6A5F55]">
                            {voucher.typeOfFunction}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-[#4E453D]">{fmtDate(voucher.checkInDate)}</td>
                        <td className="px-3 py-3 text-[#4E453D]">
                          {getShiftLabel(voucher.shift)}
                          <div className="text-[10px] text-[#8A7E72]">
                            {voucher.checkInTime} – {voucher.checkOutTime}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-[#1E1915]">
                          ₹{fmtInr(voucher.totalAmount)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>

              {/* Payment Summary */}
              <div className="border-t border-[#D8CBB8] bg-[#FAF7F2] px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 tabular-nums">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                    Total Booking Value
                  </span>
                  <span className="text-sm font-bold text-[#1E1915]">
                    ₹{fmtInr(voucher.totalAmount)}
                  </span>
                  {isRoom && <span className="ml-1 text-[10px] text-[#6A5F55]">(Incl. GST)</span>}
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                    Advance Paid
                  </span>
                  <span className="text-sm font-bold text-[#1F4D36]">
                    ₹{fmtInr(voucher.paidAmount)}
                  </span>
                  {voucher.payments[0] && (
                    <div className="text-[10px] text-[#6A5F55]">
                      dt {fmtDateTime(voucher.payments[0].paidAt)} ({voucher.payments[0].txnType})
                    </div>
                  )}
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72] block">
                    {voucher.extraPaid > 0 ? 'Extra Credit' : 'Balance Payable'}
                  </span>
                  <span
                    className={`text-sm font-extrabold ${
                      voucher.balancePayable > 0.01 ? 'text-[#8C2D2D]' : 'text-[#1F4D36]'
                    }`}
                  >
                    ₹{fmtInr(voucher.extraPaid > 0 ? voucher.extraPaid : voucher.balancePayable)}
                  </span>
                </div>
              </div>
            </section>

            {/* Instructions / Remarks */}
            {(voucher.instructions || voucher.printoutRemarks) && (
              <section className="rounded-xl border border-[#E5DDD0] bg-[#FAF7F2]/50 p-3.5 text-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A4E2D] mb-1">
                  Special Instructions / Remarks
                </div>
                <p className="text-[#3E352D] leading-relaxed whitespace-pre-wrap">
                  {[voucher.instructions, voucher.printoutRemarks].filter(Boolean).join('\n')}
                </p>
              </section>
            )}

            {/* Property Essentials, Policies & Nearby Distances (matching original Motel Divine voucher) */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl border border-[#E5DDD0] p-4 space-y-2.5">
                <h2
                  className="text-sm font-bold text-[#1E1915] border-b border-[#EDE6DA] pb-1.5"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  Property Essentials
                </h2>
                <div className="space-y-1.5 text-[11px] leading-relaxed text-[#4E453D]">
                  <div>
                    <strong className="text-[#1E1915]">Address:</strong> {property.shortAddress}
                  </div>
                  <div>
                    <strong className="text-[#1E1915]">Contact:</strong>{' '}
                    {property.phones.join(', ')}
                  </div>
                  <div>
                    <strong className="text-[#1E1915]">Email:</strong> {property.ownerEmail}
                  </div>
                </div>
                <div className="border-t border-[#EDE6DA] pt-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A4E2D] mb-1.5">
                    Nearby Distances
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    {property.distances.map((d) => (
                      <div key={d.label} className="flex justify-between gap-1">
                        <span className="text-[#6A5F55] truncate">{d.label}</span>
                        <span className="font-semibold text-[#1E1915] shrink-0">{d.dist}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5DDD0] p-4 space-y-2">
                <h2
                  className="text-sm font-bold text-[#1E1915] border-b border-[#EDE6DA] pb-1.5"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  Policies &amp; Important Remarks
                </h2>
                <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed text-[#4E453D]">
                  {property.policies.map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Quick Links & Payment QR */}
            <section className="no-print grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
              <div className={`${property.paymentQrUrl ? 'sm:col-span-8' : 'sm:col-span-12'} grid grid-cols-2 gap-2`}>
                <a
                  href={property.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#7A4E2D]" /> Google Maps
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#8A7E72]" />
                </a>
                <Link
                  to="/motelmenu"
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <UtensilsCrossed className="h-3.5 w-3.5 text-[#7A4E2D]" /> Food Menu
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#8A7E72]" />
                </Link>
                <a
                  href={property.onlineBookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span>Online Booking</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#8A7E72]" />
                </a>
                <a
                  href={property.whatsappCatalogUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span>WhatsApp Catalog</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#8A7E72]" />
                </a>
                <button
                  type="button"
                  onClick={() => navigate(`/guest/${portalCode}`)}
                  className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#34251E] px-4 py-2 text-xs font-semibold text-[#F7F3EC] hover:bg-[#49352A] cursor-pointer"
                >
                  <User className="h-3.5 w-3.5" /> Open My Guest Profile &amp; All Vouchers
                </button>
              </div>

              {property.paymentQrUrl && (
                <div className="sm:col-span-4 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-3 flex flex-col items-center justify-center text-center">
                  <img
                    src={property.paymentQrUrl}
                    alt="Motel Divine Payment UPI QR"
                    className="h-28 w-28 rounded-lg border border-[#DCD3C4] bg-white p-1 object-contain"
                  />
                  <div className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-[#4E453D]">
                    Payment / GPay UPI
                  </div>
                </div>
              )}
            </section>
          </div>
        </article>
      </main>

      {/* Exact PMS Footer Line */}
      <footer className="no-print border-t border-[#E5DDD0] bg-[#FFFDFA] px-4 py-4 text-center text-[11px] leading-relaxed text-[#6A5F55]">
        <div>© 2026 Motel Divine International. All rights reserved.</div>
        <div className="mt-0.5">
          Developed by{' '}
          <a
            href="https://wa.me/916204635073"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#1F4D36] underline-offset-2 hover:underline"
          >
            Abhishek Singh Sahil (+91 6204635073)
          </a>
        </div>
      </footer>
    </div>
  );
}
