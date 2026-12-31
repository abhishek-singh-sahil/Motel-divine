import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Phone,
  Printer,
  ReceiptText,
  ShieldCheck,
  User,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import AddToCalendarButton from '../components/AddToCalendarButton';
import { apiFetch, getSocketUrl } from '../services/apiClient';
import {
  type GuestPortalResponse,
  type GuestVoucher,
  type HotelPropertyInfo,
  addOneDayIso,
  fmtDate,
  fmtDateTime,
  fmtInr,
  getMealPlanLabel,
  getNightsCount,
  getShiftLabel,
  getStayCountdown,
  numberToWordsIndian,
} from '../types/guestPortal';

const LAZY_BATCH_SIZE = 6;

function getBadgeMeta(status: string): { label: string; cls: string; rail: string } {
  switch (status) {
    case 'CHECKED_IN':
      return {
        label: 'Checked In',
        cls: 'bg-[#E6F4EE] text-[#0F6E4B] border-[#B2DEC8]',
        rail: '#0F6E4B',
      };
    case 'BOOKED':
      return {
        label: 'Confirmed',
        cls: 'bg-[#E8F1FA] text-[#004A80] border-[#B7D4EE]',
        rail: '#0077B6',
      };
    case 'CHECKED_OUT':
      return {
        label: 'Completed',
        cls: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
        rail: '#64748B',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        cls: 'bg-[#FEECEC] text-[#991B1B] border-[#F5BDBD]',
        rail: '#B91C1C',
      };
    default:
      return {
        label: status.replace(/_/g, ' '),
        cls: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
        rail: '#64748B',
      };
  }
}

function GuestFooter() {
  return (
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
  );
}

/** Observes a sentinel element to progressively reveal more items on scroll (true lazy loading) */
function useLazyReveal(total: number, resetKey: string) {
  const [visibleCount, setVisibleCount] = useState(LAZY_BATCH_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(LAZY_BATCH_SIZE);
  }, [resetKey, total]);

  useEffect(() => {
    if (visibleCount >= total) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(total, prev + LAZY_BATCH_SIZE));
        }
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visibleCount, total]);

  return {
    visibleCount,
    hasMore: visibleCount < total,
    sentinelRef,
    showMore: () => setVisibleCount((prev) => Math.min(total, prev + LAZY_BATCH_SIZE)),
  };
}

function LiveBillDetail({
  voucher,
  property,
  onBack,
}: {
  voucher: GuestVoucher;
  property: HotelPropertyInfo;
  onBack?: () => void;
}) {
  const isRoom = voucher.kind === 'ROOM';
  const gst = voucher.gst;
  const meta = getBadgeMeta(voucher.status);
  const foodItems = voucher.services?.food ?? [];
  const miscItems = voucher.services?.misc ?? [];
  const roomList = voucher.rooms?.map((r) => `${r.roomNumber}`).join(', ') || '';

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#002B49] hover:bg-[#F1F5F9] cursor-pointer"
          >
            ← All Bills
          </button>
        ) : (
          <div />
        )}
        <div className="flex items-center gap-2">
          <AddToCalendarButton voucher={voucher} property={property} variant="outline" />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#002B49] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003D66] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>

      <article className="overflow-hidden rounded-xl border border-[#D6DCE5] bg-white shadow-[0_1px_4px_rgba(0,43,73,0.05)] print:border-0 print:shadow-none">
        <div className="h-1.5 w-full bg-[#002B49]" />

        {/* Radisson-style White Bill Header */}
        <div className="border-b border-[#E2E8F0] px-5 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/motel-divine-crest.png"
              alt="Motel Divine"
              className="h-9 w-9 object-contain shrink-0"
              width={36}
              height={36}
            />
            <div>
              <img
                src="/motel-divine-wordmark.png"
                alt="Motel Divine International"
                className="h-5 sm:h-6 w-auto max-w-[200px] object-contain object-left"
              />
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                48, Civil Lines, Opp. Bus Stand, Near IIT Roorkee-247667, Uttarakhand
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-col sm:items-end gap-1.5">
            <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.cls}`}>
              {voucher.status === 'CHECKED_IN' ? 'Live Running Bill' : 'Tax Invoice / Final Bill'}
            </span>
            {voucher.invoice?.invoiceNumber && (
              <span className="font-mono text-xs font-bold text-[#002B49]">
                {voucher.invoice.invoiceNumber}
              </span>
            )}
          </div>
        </div>

        {/* Guest & Stay Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 text-xs sm:grid-cols-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Guest</div>
            <div className="mt-0.5 font-bold text-[#002B49]">{voucher.guestName}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              {isRoom ? 'Room(s)' : 'Hall'}
            </div>
            <div className="mt-0.5 font-bold text-[#0F172A]">
              {isRoom ? roomList || '--' : voucher.hallName || '--'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              {isRoom ? 'Check-In' : 'Event Date'}
            </div>
            <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
              {fmtDate(voucher.checkInDate)}
              {isRoom && voucher.checkInTime ? (
                <span className="block text-[10px] font-normal text-[#64748B]">{voucher.checkInTime}</span>
              ) : null}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              {isRoom ? 'Check-Out' : 'Shift'}
            </div>
            <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
              {isRoom ? fmtDate(voucher.checkOutDate) : getShiftLabel(voucher.shift)}
              {isRoom && voucher.checkOutTime ? (
                <span className="block text-[10px] font-normal text-[#64748B]">{voucher.checkOutTime}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="space-y-5 p-5 text-xs">
          {isRoom && gst ? (
            <>
              <section className="print-avoid-break space-y-2">
                <div className="flex items-baseline justify-between border-b border-[#002B49] pb-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#002B49]">
                    Room Stay Charges
                  </h3>
                  <span className="text-[10px] font-medium text-[#64748B]">Incl. 5% GST</span>
                </div>
                <div className="divide-y divide-[#F1F5F9]">
                  {(voucher.roomStays ?? []).map((rs) => (
                    <div key={rs.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0F172A]">Room {rs.roomNumber}</div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {fmtDate(rs.stayDate)} → {fmtDate(addOneDayIso(rs.stayDate))}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-semibold text-[#0F172A]">₹{fmtInr(rs.baseRateExGst)}</div>
                        <div className="text-[10px] text-[#94A3B8]">Base</div>
                      </div>
                    </div>
                  ))}
                  {(voucher.extraBedRate ?? 0) > 0 && (
                    <div className="flex items-center justify-between gap-2 py-2">
                      <div className="font-semibold text-[#0F172A]">Extra Bed</div>
                      <div className="font-semibold text-[#0F172A] tabular-nums">
                        ₹{fmtInr((voucher.extraBedRate ?? 0) / 1.05)}
                      </div>
                    </div>
                  )}
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 space-y-1 text-[11px] tabular-nums">
                  <div className="flex justify-between text-[#334155]">
                    <span>Base Amount</span>
                    <span>₹{fmtInr(gst.roomBaseExGst)}</span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>CGST (2.5%)</span>
                    <span>₹{fmtInr(gst.roomCgst)}</span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>SGST (2.5%)</span>
                    <span>₹{fmtInr(gst.roomSgst)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#E2E8F0] pt-1 font-bold text-[#002B49]">
                    <span>Room Subtotal</span>
                    <span>₹{fmtInr(gst.roomGross)}</span>
                  </div>
                </div>
              </section>

              <section className="print-avoid-break space-y-2">
                <div className="flex items-baseline justify-between border-b border-[#002B49] pb-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#002B49]">
                    Dining &amp; Room Service
                  </h3>
                  <span className="text-[10px] font-medium text-[#64748B]">Incl. 5% GST</span>
                </div>
                {foodItems.length > 0 ? (
                  <>
                    <div className="divide-y divide-[#F1F5F9]">
                      {foodItems.map((item) => (
                        <div key={item.id} className="flex items-start justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#0F172A]">
                              {item.quantity}× {item.description}
                            </div>
                            <div className="text-[11px] text-[#64748B] tabular-nums">
                              {fmtDate(item.createdAt)}
                              {item.roomNumber ? ` · Room ${item.roomNumber}` : ''}
                            </div>
                          </div>
                          <div className="shrink-0 font-semibold text-[#0F172A] tabular-nums">
                            ₹{fmtInr(item.baseAmount)}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 space-y-1 text-[11px] tabular-nums">
                      <div className="flex justify-between text-[#334155]">
                        <span>Food Base Amount</span>
                        <span>₹{fmtInr(gst.foodBaseExGst)}</span>
                      </div>
                      <div className="flex justify-between text-[#64748B]">
                        <span>CGST (2.5%)</span>
                        <span>₹{fmtInr(gst.foodCgst)}</span>
                      </div>
                      <div className="flex justify-between text-[#64748B]">
                        <span>SGST (2.5%)</span>
                        <span>₹{fmtInr(gst.foodSgst)}</span>
                      </div>
                      <div className="flex justify-between border-t border-[#E2E8F0] pt-1 font-bold text-[#002B49]">
                        <span>Food Subtotal</span>
                        <span>₹{fmtInr(gst.foodTotal)}</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="py-1 text-[11px] text-[#64748B]">No food orders added yet.</p>
                )}
              </section>

              {miscItems.length > 0 && (
                <section className="print-avoid-break space-y-2">
                  <div className="flex items-baseline justify-between border-b border-[#002B49] pb-1.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#002B49]">
                      Miscellaneous Charges
                    </h3>
                    <span className="text-[10px] font-medium text-[#64748B]">No GST</span>
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {miscItems.map((item) => (
                      <div key={item.id} className="flex items-start justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F172A]">{item.description}</div>
                          <div className="text-[11px] text-[#64748B]">{fmtDate(item.createdAt)}</div>
                        </div>
                        <div className="shrink-0 font-semibold text-[#0F172A] tabular-nums">
                          ₹{fmtInr(item.totalAmount)}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-[11px] font-bold text-[#002B49] tabular-nums">
                    <span>Misc Total (No GST)</span>
                    <span>₹{fmtInr(gst.miscTotal)}</span>
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="print-avoid-break space-y-2">
              <div className="border-b border-[#002B49] pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#002B49]">
                Banquet / Hall Charges
              </div>
              <div className="flex items-center justify-between py-2">
                <div>
                  <div className="font-semibold text-[#0F172A]">{voucher.hallName}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {voucher.typeOfFunction} · {getShiftLabel(voucher.shift)} ({voucher.checkInTime} –{' '}
                    {voucher.checkOutTime})
                  </div>
                </div>
                <div className="font-bold text-[#002B49] tabular-nums">
                  ₹{fmtInr(voucher.totalAmount)}
                </div>
              </div>
            </section>
          )}

          <section className="print-avoid-break space-y-2">
            <div className="border-b border-[#002B49] pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#002B49]">
              Payments Received
            </div>
            {voucher.payments.length > 0 ? (
              <div className="divide-y divide-[#F1F5F9]">
                {voucher.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F6E4B]">
                        {p.txnType} {p.isAdvance ? '· Advance' : '· Settlement'}
                      </div>
                      <div className="text-[11px] text-[#64748B] tabular-nums">
                        {fmtDateTime(p.paidAt)}
                        {p.notes ? ` · ${p.notes}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 font-bold text-[#0F6E4B] tabular-nums">
                      − ₹{fmtInr(p.amount)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-1 text-[11px] text-[#64748B]">No payments recorded yet.</p>
            )}
          </section>

          <section className="print-avoid-break rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-2 tabular-nums">
            {gst && gst.discountAmount > 0 && (
              <div className="flex justify-between text-[#0F6E4B]">
                <span>Discount Applied</span>
                <span className="font-semibold">− ₹{fmtInr(gst.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-[#002B49]">
              <span>Total Bill Amount</span>
              <span>₹{fmtInr(voucher.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-[#0F6E4B] font-semibold">
              <span>Total Paid</span>
              <span>₹{fmtInr(voucher.paidAmount)}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-[#CBD5E1] pt-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#002B49]">
                {voucher.extraPaid > 0 ? 'Extra Advance Paid' : 'Balance Payable'}
              </span>
              <span
                className={`text-lg font-extrabold tabular-nums ${
                  voucher.balancePayable > 0.01
                    ? 'text-[#B91C1C]'
                    : voucher.extraPaid > 0.01
                      ? 'text-[#0F6E4B]'
                      : 'text-[#002B49]'
                }`}
              >
                ₹{fmtInr(voucher.extraPaid > 0 ? voucher.extraPaid : voucher.balancePayable)}
              </span>
            </div>
            <div className="text-right text-[11px] italic text-[#64748B]">
              Rupees{' '}
              {numberToWordsIndian(
                voucher.extraPaid > 0 ? voucher.extraPaid : voucher.balancePayable,
              )}{' '}
              Only
            </div>
          </section>
        </div>
      </article>
    </div>
  );
}

export default function GuestPortalPage() {
  const { portalCode = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'bills' ? 'bills' : 'profile';
  const initialBillId = searchParams.get('bill') || null;

  const [tab, setTab] = useState<'profile' | 'bills'>(initialTab);
  const [selectedBillId, setSelectedBillId] = useState<string | null>(initialBillId);
  const [data, setData] = useState<GuestPortalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);
  const [syncFlash, setSyncFlash] = useState(false);

  const voucherLazy = useLazyReveal(data?.vouchers.length ?? 0, `vouchers-${portalCode}`);
  const billsLazy = useLazyReveal(data?.bills.length ?? 0, `bills-${portalCode}`);

  useEffect(() => {
    const t = searchParams.get('tab');
    const bid = searchParams.get('bill');
    if (t === 'bills') setTab('bills');
    else setTab('profile');
    setSelectedBillId(bid);
  }, [searchParams]);

  useEffect(() => {
    const prevTitle = document.title;
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow, noarchive';
    document.head.appendChild(robots);
    return () => {
      document.title = prevTitle;
      robots.remove();
    };
  }, []);

  const loadPortal = useCallback(
    async (quiet = false) => {
      if (!portalCode) return;
      if (!quiet) setLoading(true);
      try {
        const res = await apiFetch<GuestPortalResponse>(
          `/api/guest-portal/${encodeURIComponent(portalCode)}`,
        );
        setData(res);
        setError('');
        document.title = `${res.profile.fullName} — Motel Divine International`;
        if (quiet) {
          setSyncFlash(true);
          window.setTimeout(() => setSyncFlash(false), 1200);
        }
      } catch (err) {
        if (!quiet) {
          setError(err instanceof Error ? err.message : 'Unable to load guest profile.');
        }
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [portalCode],
  );

  useEffect(() => {
    void loadPortal(false);
  }, [loadPortal]);

  useEffect(() => {
    if (!portalCode) return;
    const socket = io(getSocketUrl(), {
      auth: { scope: 'guest-portal', portalCode },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
    });
    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on('guest-portal:updated', () => {
      void loadPortal(true);
    });
    return () => {
      socket.disconnect();
    };
  }, [portalCode, loadPortal]);

  const switchTab = (next: 'profile' | 'bills', billId?: string | null) => {
    setTab(next);
    const params = new URLSearchParams();
    if (next === 'bills') params.set('tab', 'bills');
    if (billId) params.set('bill', billId);
    setSelectedBillId(billId ?? null);
    setSearchParams(params, { replace: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] flex flex-col">
        <div className="h-14 border-b border-[#E2E8F0] px-4 flex items-center justify-between">
          <div className="h-6 w-36 rounded bg-[#F1F5F9] animate-pulse" />
          <div className="h-7 w-20 rounded-full bg-[#F1F5F9] animate-pulse" />
        </div>
        <div className="mx-auto w-full max-w-3xl p-4 space-y-4">
          <div className="h-44 rounded-xl bg-[#F1F5F9] animate-pulse" />
          <div className="h-24 rounded-xl bg-[#F1F5F9] animate-pulse" />
          <div className="h-36 rounded-xl bg-[#F1F5F9] animate-pulse" />
          <div className="h-36 rounded-xl bg-[#F1F5F9] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <img
            src="/motel-divine-crest.png"
            alt="Motel Divine"
            className="h-12 w-12 mb-3 object-contain"
          />
          <h1 className="text-xl font-bold text-[#002B49]">Guest Link Unavailable</h1>
          <p className="mt-1.5 max-w-xs text-xs text-[#64748B]">
            {error || 'This link may be incorrect or no longer active. Please contact reception.'}
          </p>
          <a
            href="tel:+919319621542"
            className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#002B49] px-5 py-2.5 text-xs font-semibold text-white"
          >
            <Phone className="w-3.5 h-3.5" /> Call Reception (9319621542)
          </a>
        </div>
        <GuestFooter />
      </div>
    );
  }

  const { profile, vouchers, bills, property } = data;
  const initials = (profile.fullName || 'G')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
  const activeBill = selectedBillId ? bills.find((b) => b.id === selectedBillId) ?? null : null;
  const bal = profile.previousBalance || 0;
  const heroPhoto = property.hotelImageUrl || '/motel-divine-exterior.webp';
  const lobbyPhoto = property.lobbyImageUrl || '/motel-divine-lobby.webp';
  const visibleVouchers = vouchers.slice(0, voucherLazy.visibleCount);
  const visibleBills = bills.slice(0, billsLazy.visibleCount);

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A] flex flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] print:bg-white print:pb-0">
      {/* Crisp White Sticky Header */}
      <header className="no-print sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={() => switchTab('profile', null)}
            className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
          >
            <img
              src="/motel-divine-crest.png"
              alt="Motel Divine"
              className="h-8 w-8 shrink-0 object-contain"
              width={32}
              height={32}
            />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[14px] font-bold tracking-tight text-[#002B49]">
                Motel Divine
              </div>
              <div className="text-[10px] font-semibold tracking-wider uppercase text-[#0077B6]">
                Guest Portal
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                syncFlash
                  ? 'border-[#0F6E4B] bg-[#E6F4EE] text-[#0F6E4B]'
                  : liveConnected
                    ? 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F6E4B]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
              }`}
              title="Live synced with Motel Divine front desk"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveConnected ? 'bg-[#0F6E4B]' : 'bg-[#94A3B8]'
                }`}
              />
              {syncFlash ? 'Updated' : liveConnected ? 'Live' : 'Synced'}
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print Page"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#002B49] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden xs:inline sm:inline">Print</span>
            </button>
            <a
              href={`tel:+91${property.primaryPhone}`}
              aria-label="Call Reception"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#002B49] hover:bg-[#F1F5F9]"
            >
              <Phone className="h-4 w-4" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-3 py-4 sm:px-4 sm:py-5 space-y-4 print:p-0 print:max-w-none">
        {tab === 'profile' ? (
          <>
            {/* Clean White Radisson Blu-Style Guest Profile Card with Hotel Exterior Banner */}
            <section className="print-avoid-break overflow-hidden rounded-xl border border-[#D6DCE5] bg-white shadow-[0_1px_4px_rgba(0,43,73,0.05)] print:border print:shadow-none">
              <div className="relative h-28 sm:h-36 w-full bg-[#002B49] overflow-hidden">
                <img
                  src={heroPhoto}
                  alt="Motel Divine International Roorkee"
                  fetchPriority="high"
                  decoding="async"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#001D33]/80 via-[#001D33]/25 to-transparent" />
                <div className="absolute top-3 right-3 no-print">
                  <span
                    className={`inline-flex sm:hidden items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold ${
                      liveConnected ? 'text-[#0F6E4B]' : 'text-[#64748B]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        liveConnected ? 'bg-[#0F6E4B]' : 'bg-[#94A3B8]'
                      }`}
                    />
                    {syncFlash ? 'Updated' : liveConnected ? 'Live' : 'Synced'}
                  </span>
                </div>
                <div className="absolute bottom-2.5 right-3 left-28 sm:left-32 text-right text-white">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/85">
                    Motel Divine International
                  </div>
                  <div className="text-[11px] text-white/80 truncate">
                    Civil Lines · Near IIT Roorkee
                  </div>
                </div>
              </div>

              <div className="px-5 pb-4">
                <div className="flex items-end gap-4 -mt-9 sm:-mt-10 relative z-10">
                  {profile.facePhotoUrl ? (
                    <img
                      src={profile.facePhotoUrl}
                      alt={profile.fullName}
                      decoding="async"
                      width={80}
                      height={80}
                      className="h-18 w-18 sm:h-20 sm:w-20 shrink-0 rounded-full object-cover border-4 border-white bg-[#F1F5F9] shadow-sm"
                    />
                  ) : (
                    <div className="h-18 w-18 sm:h-20 sm:w-20 shrink-0 rounded-full bg-[#002B49] text-white border-4 border-white flex items-center justify-center text-xl font-bold tracking-wide shadow-sm">
                      {initials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 pt-9 sm:pt-11 pb-0.5">
                    <h1 className="text-lg sm:text-xl font-bold leading-snug text-[#002B49] break-words">
                      {profile.fullName}
                    </h1>
                    {profile.company && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-[#64748B]">
                        <Building2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">{profile.company}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {profile.idVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#B2DEC8] bg-[#E6F4EE] px-2.5 py-0.5 text-[10px] font-bold text-[#0F6E4B]">
                      <ShieldCheck className="h-3 w-3" />
                      ID Verified{profile.idMasked ? ` · ${profile.idMasked}` : ''}
                    </span>
                  )}
                  {profile.memberSince && (
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Guest since {new Date(profile.memberSince).getFullYear()}
                    </span>
                  )}
                </div>
              </div>

              {/* Account Balance Strip */}
              <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`h-9 w-9 shrink-0 rounded-lg flex items-center justify-center border ${
                      bal < 0
                        ? 'bg-[#FEECEC] border-[#F5BDBD] text-[#B91C1C]'
                        : bal > 0
                          ? 'bg-[#E6F4EE] border-[#B2DEC8] text-[#0F6E4B]'
                          : 'bg-white border-[#CBD5E1] text-[#002B49]'
                    }`}
                  >
                    <Wallet className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                      Account Balance
                    </div>
                    <div className="text-xs font-medium text-[#334155]">
                      {bal < 0
                        ? 'Pending balance (Udhar)'
                        : bal > 0
                          ? 'Advance credit available'
                          : 'All dues settled'}
                    </div>
                  </div>
                </div>
                <div
                  className={`shrink-0 text-lg font-extrabold tabular-nums ${
                    bal < 0 ? 'text-[#B91C1C]' : bal > 0 ? 'text-[#0F6E4B]' : 'text-[#002B49]'
                  }`}
                >
                  {bal > 0 ? '+' : bal < 0 ? '−' : ''}₹{fmtInr(Math.abs(bal))}
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] border-t border-[#E2E8F0] text-center bg-white">
                <div className="py-2.5">
                  <div className="text-base font-extrabold text-[#002B49] tabular-nums">
                    {profile.totalStays ?? 0}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Stays
                  </div>
                </div>
                <div className="py-2.5">
                  <div className="text-base font-extrabold text-[#002B49] tabular-nums">
                    {profile.totalEvents ?? 0}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Events
                  </div>
                </div>
                <div className="py-2.5">
                  <div className="text-base font-extrabold text-[#002B49] tabular-nums">
                    {vouchers.length}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Vouchers
                  </div>
                </div>
              </div>

              {(profile.mobileNumber || profile.email || profile.address) && (
                <div className="border-t border-[#E2E8F0] px-5 py-3.5 space-y-2 text-xs text-[#334155]">
                  {profile.mobileNumber && (
                    <div className="flex items-center gap-2.5">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#0077B6]" />
                      <span className="tabular-nums font-medium">{profile.mobileNumber}</span>
                    </div>
                  )}
                  {profile.email && (
                    <div className="flex items-center gap-2.5">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#0077B6]" />
                      <span className="truncate">{profile.email}</span>
                    </div>
                  )}
                  {profile.address && (
                    <div className="flex items-start gap-2.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#0077B6]" />
                      <span className="leading-relaxed">{profile.address}</span>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Booking Vouchers Section (Latest / Active on Top + Progressive Lazy Loading) */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between px-0.5">
                <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#002B49]">
                  Booking Vouchers
                </h2>
                <span className="text-[11px] font-medium text-[#64748B]">
                  {vouchers.length} total · Latest first
                </span>
              </div>

              {vouchers.length === 0 ? (
                <div className="rounded-xl border border-[#D6DCE5] bg-white p-6 text-center text-xs text-[#64748B]">
                  No bookings recorded yet for this profile.
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleVouchers.map((v, idx) => {
                    const meta = getBadgeMeta(v.status);
                    const isRoom = v.kind === 'ROOM';
                    const countdown = getStayCountdown(v.checkInDate, v.checkOutDate, v.status);
                    const nights = getNightsCount(v.checkInDate, v.checkOutDate);
                    const titleLabel = isRoom
                      ? v.rooms && v.rooms.length > 0
                        ? `Room ${v.rooms.map((r) => r.roomNumber).join(', ')}`
                        : 'Room Reservation'
                      : v.hallName || 'Banquet Hall';

                    return (
                      <article
                        key={`${v.kind}-${v.id}`}
                        className={`print-avoid-break rounded-xl border border-[#D6DCE5] bg-white shadow-[0_1px_3px_rgba(0,43,73,0.04)] overflow-visible ${
                          idx >= 2 ? 'guest-lazy-card' : ''
                        }`}
                        style={{ borderLeftWidth: '4px', borderLeftColor: meta.rail }}
                      >
                        <div className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#002B49] bg-[#F1F5F9] px-2 py-0.5 rounded border border-[#CBD5E1]">
                                  {v.bvSlug ? v.bvSlug.toUpperCase() : 'VOUCHER'}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.cls}`}
                                >
                                  {meta.label}
                                </span>
                                {v.status === 'BOOKED' && (
                                  <span className="text-[10px] font-semibold text-[#0077B6]">
                                    · {countdown.label}
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-1.5 text-base font-bold text-[#002B49]">
                                {titleLabel}
                              </h3>
                              <p className="text-[11px] text-[#64748B]">
                                {isRoom
                                  ? `${v.rooms?.[0]?.categoryName || v.source} · ${getMealPlanLabel(v.mealPlan)} · ${nights}N`
                                  : `${v.typeOfFunction || 'Event'} · ${getShiftLabel(v.shift)}`}
                              </p>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                                Total
                              </div>
                              <div className="text-sm font-extrabold text-[#002B49]">
                                ₹{fmtInr(v.totalAmount)}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-[#E2E8F0] py-2 text-[11px] text-[#334155] tabular-nums">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <Calendar className="h-3.5 w-3.5 text-[#0077B6]" />
                              {fmtDate(v.checkInDate)}
                              {isRoom ? ` → ${fmtDate(v.checkOutDate)}` : ''}
                            </span>
                            {isRoom && v.checkInTime && (
                              <span className="inline-flex items-center gap-1 text-[#64748B]">
                                <Clock className="h-3 w-3" /> {v.checkInTime}
                              </span>
                            )}
                            <span className="text-[#0F6E4B] font-semibold">
                              Paid: ₹{fmtInr(v.paidAmount)}
                            </span>
                            {v.balancePayable > 0.01 && (
                              <span className="text-[#B91C1C] font-semibold">
                                Due: ₹{fmtInr(v.balancePayable)}
                              </span>
                            )}
                          </div>

                          <div className="no-print flex flex-wrap items-center gap-2">
                            {v.bvSlug && (
                              <button
                                type="button"
                                onClick={() => navigate(`/guest/${portalCode}/${v.bvSlug}`)}
                                className="flex-1 min-w-[120px] min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#002B49] hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5 text-[#0077B6]" />
                                Open Voucher
                              </button>
                            )}
                            {v.hasBill ? (
                              <button
                                type="button"
                                onClick={() => switchTab('bills', v.id)}
                                className="flex-1 min-w-[110px] min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#002B49] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#003D66] cursor-pointer"
                              >
                                <ReceiptText className="h-3.5 w-3.5" />
                                {v.isCurrent ? 'Live Bill' : 'View Bill'}
                              </button>
                            ) : (
                              <span className="flex-1 min-w-[120px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] px-3 py-1.5 text-[11px] font-medium text-[#64748B] text-center">
                                Bill after check-in
                              </span>
                            )}
                            <AddToCalendarButton
                              voucher={v}
                              property={property}
                              variant="compact"
                              align="right"
                              className="w-full sm:w-auto"
                            />
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  {voucherLazy.hasMore && (
                    <div ref={voucherLazy.sentinelRef} className="no-print text-center pt-1">
                      <button
                        type="button"
                        onClick={voucherLazy.showMore}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#002B49] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        Load more vouchers ({vouchers.length - voucherLazy.visibleCount} remaining)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Hotel Interior Showcase & Concierge Links (Lazy Loaded) */}
            <section className="no-print guest-lazy-card overflow-hidden rounded-xl border border-[#D6DCE5] bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-5 h-36 sm:h-auto bg-[#F1F5F9]">
                  <img
                    src={lobbyPhoto}
                    alt="Motel Divine International Lobby"
                    loading="lazy"
                    decoding="async"
                    width={500}
                    height={281}
                    className="h-full w-full object-cover object-center"
                  />
                </div>
                <div className="sm:col-span-7 p-4 space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#002B49]">
                    Hotel Concierge &amp; Quick Links
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <a
                      href={`tel:+91${property.primaryPhone}`}
                      className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#D6DCE5] bg-[#F8FAFC] px-3 py-2 font-semibold text-[#002B49] hover:bg-[#F1F5F9]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-[#0077B6]" /> Reception
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                    </a>
                    <a
                      href={property.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#D6DCE5] bg-[#F8FAFC] px-3 py-2 font-semibold text-[#002B49] hover:bg-[#F1F5F9]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#0077B6]" /> Directions
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8]" />
                    </a>
                    <Link
                      to="/motelmenu"
                      className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#D6DCE5] bg-[#F8FAFC] px-3 py-2 font-semibold text-[#002B49] hover:bg-[#F1F5F9]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <UtensilsCrossed className="h-3.5 w-3.5 text-[#0077B6]" /> Food Menu
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                    </Link>
                    <a
                      href={property.whatsappCatalogUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#D6DCE5] bg-[#F8FAFC] px-3 py-2 font-semibold text-[#002B49] hover:bg-[#F1F5F9]"
                    >
                      <span>Catalog</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8]" />
                    </a>
                  </div>
                </div>
              </div>

              <details className="border-t border-[#E2E8F0] px-4 py-1 text-xs text-[#334155]">
                <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between font-semibold text-[#002B49]">
                  <span>Hotel Policies &amp; Nearby Distances</span>
                  <ChevronDown className="h-4 w-4 text-[#64748B]" />
                </summary>
                <div className="pb-3 pt-1 space-y-3 text-[11px] leading-relaxed">
                  <ul className="list-disc pl-4 space-y-1 text-[#475569]">
                    {property.policies.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-[#E2E8F0] pt-2">
                    {property.distances.map((d) => (
                      <div key={d.label} className="flex justify-between gap-2 text-[11px]">
                        <span className="text-[#64748B]">{d.label}</span>
                        <span className="font-semibold text-[#0F172A] shrink-0">{d.dist}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </details>
            </section>
          </>
        ) : activeBill ? (
          <LiveBillDetail
            voucher={activeBill}
            property={property}
            onBack={() => switchTab('bills', null)}
          />
        ) : (
          <section className="space-y-4">
            <div className="px-0.5">
              <h1 className="text-lg font-bold text-[#002B49]">Stays &amp; Bills</h1>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Select any checked-in or past stay to view or print your live itemized GST bill.
              </p>
            </div>

            {bills.length === 0 ? (
              <div className="rounded-xl border border-[#D6DCE5] bg-white p-8 text-center space-y-2">
                <ReceiptText className="mx-auto h-7 w-7 text-[#64748B]" />
                <p className="text-sm font-bold text-[#002B49]">No Bills Available Yet</p>
                <p className="text-xs text-[#64748B]">
                  Your itemized bill appears automatically once you check in.
                </p>
                <button
                  type="button"
                  onClick={() => switchTab('profile', null)}
                  className="mt-2 inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#002B49] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  View Booking Vouchers
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleBills.map((b, idx) => {
                  const meta = getBadgeMeta(b.status);
                  const isRoom = b.kind === 'ROOM';
                  const titleLabel = isRoom
                    ? b.rooms && b.rooms.length > 0
                      ? `Room ${b.rooms.map((r) => r.roomNumber).join(', ')}`
                      : 'Room Stay'
                    : b.hallName || 'Banquet Hall';
                  return (
                    <button
                      key={`${b.kind}-${b.id}`}
                      type="button"
                      onClick={() => switchTab('bills', b.id)}
                      className={`w-full text-left rounded-xl border border-[#D6DCE5] bg-white p-4 hover:bg-[#F8FAFC] transition cursor-pointer flex items-center justify-between gap-3 ${
                        idx >= 4 ? 'guest-lazy-card' : ''
                      }`}
                      style={{ borderLeftWidth: '4px', borderLeftColor: meta.rail }}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.cls}`}
                          >
                            {b.isCurrent ? 'Ongoing · Live Bill' : 'Completed'}
                          </span>
                          {b.bvSlug && (
                            <span className="font-mono text-[10px] font-bold uppercase text-[#002B49]">
                              {b.bvSlug.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="text-base font-bold text-[#002B49]">{titleLabel}</div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {fmtDate(b.checkInDate)}
                          {isRoom ? ` → ${fmtDate(b.checkOutDate)}` : ` · ${getShiftLabel(b.shift)}`}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums space-y-0.5">
                        <div className="text-sm font-extrabold text-[#002B49]">
                          ₹{fmtInr(b.totalAmount)}
                        </div>
                        {b.balancePayable > 0.01 ? (
                          <div className="text-[11px] font-semibold text-[#B91C1C]">
                            Due ₹{fmtInr(b.balancePayable)}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F6E4B]">
                            <CheckCircle2 className="h-3 w-3" /> Paid
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}

                {billsLazy.hasMore && (
                  <div ref={billsLazy.sentinelRef} className="no-print text-center pt-1">
                    <button
                      type="button"
                      onClick={billsLazy.showMore}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#002B49] hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      Load more bills ({bills.length - billsLazy.visibleCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      <GuestFooter />

      {/* Crisp White Bottom Navigation Bar (safe-area aware for WhatsApp in-app browser) */}
      <nav
        aria-label="Guest Portal Navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-30 border-t border-[#E2E8F0] bg-white/98 backdrop-blur-sm"
        style={{ paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto grid max-w-3xl grid-cols-3 pt-1">
          <button
            type="button"
            onClick={() => switchTab('profile', null)}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer transition ${
              tab === 'profile' ? 'text-[#002B49]' : 'text-[#64748B] hover:text-[#002B49]'
            }`}
          >
            <User className={`h-5 w-5 ${tab === 'profile' ? 'stroke-[2.4] text-[#0077B6]' : ''}`} />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('bills', null)}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer transition ${
              tab === 'bills' ? 'text-[#002B49]' : 'text-[#64748B] hover:text-[#002B49]'
            }`}
          >
            <span className="relative">
              <ReceiptText
                className={`h-5 w-5 ${tab === 'bills' ? 'stroke-[2.4] text-[#0077B6]' : ''}`}
              />
              {bills.length > 0 && (
                <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 rounded-full bg-[#002B49] px-1 text-[9px] font-bold text-white flex items-center justify-center">
                  {bills.length}
                </span>
              )}
            </span>
            <span>Bills</span>
          </button>

          <Link
            to="/motelmenu"
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#64748B] hover:text-[#002B49]"
          >
            <UtensilsCrossed className="h-5 w-5" />
            <span>Menu</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
