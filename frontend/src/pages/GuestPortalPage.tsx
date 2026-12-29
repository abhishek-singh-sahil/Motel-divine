import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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
import { apiFetch, getSocketUrl } from '../services/apiClient';
import {
  type GuestPortalResponse,
  type GuestVoucher,
  addOneDayIso,
  fmtDate,
  fmtDateTime,
  fmtInr,
  getMealPlanLabel,
  getShiftLabel,
  getStatusMeta,
  numberToWordsIndian,
} from '../types/guestPortal';

function GuestFooter() {
  return (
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
  );
}

function LiveBillDetail({ voucher, onBack }: { voucher: GuestVoucher; onBack?: () => void }) {
  const isRoom = voucher.kind === 'ROOM';
  const gst = voucher.gst;
  const meta = getStatusMeta(voucher.status);
  const foodItems = voucher.services?.food ?? [];
  const miscItems = voucher.services?.misc ?? [];
  const roomList = voucher.rooms?.map((r) => `${r.roomNumber}`).join(', ') || '';

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-2">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#DCD3C4] bg-[#FFFDFA] px-3 py-1.5 text-xs font-semibold text-[#1E1915] hover:bg-[#F3EDE3] cursor-pointer"
          >
            ← All Bills
          </button>
        ) : (
          <div />
        )}
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E1915] px-3.5 py-1.5 text-xs font-semibold text-[#FFFDFA] hover:bg-[#352C25] cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print / Save PDF
        </button>
      </div>

      <article className="overflow-hidden rounded-2xl border border-[#DCD3C4] bg-[#FFFDFA] shadow-[0_1px_3px_rgba(30,25,21,0.05)]">
        {/* Letterhead */}
        <div className="border-b border-[#E5DDD0] px-5 py-5 text-center">
          <div className="mx-auto mb-2 flex items-center justify-center gap-2">
            <img
              src="/motel-divine-crest.png"
              alt="Motel Divine"
              className="h-8 w-8 object-contain"
              width={32}
              height={32}
            />
            <span
              className="text-lg font-bold tracking-tight text-[#1E1915]"
              style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
            >
              Motel Divine International
            </span>
          </div>
          <p className="text-[11px] text-[#6A5F55]">
            48, Civil Lines, Opp. Bus Stand, Near IIT Roorkee-247667, Uttarakhand
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
              {voucher.status === 'CHECKED_IN' ? 'Live Running Bill' : 'Finalized Bill'}
            </span>
            {voucher.invoice?.invoiceNumber && (
              <span className="rounded-full border border-[#E5DDD0] bg-[#F6F2EB] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#4E453D]">
                {voucher.invoice.invoiceNumber}
              </span>
            )}
            {voucher.bvSlug && (
              <span className="rounded-full border border-[#E5DDD0] bg-[#F6F2EB] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#7A4E2D]">
                {voucher.bvSlug}
              </span>
            )}
          </div>
        </div>

        {/* Guest & Stay Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-[#E5DDD0] bg-[#FAF7F2] px-5 py-3.5 text-xs sm:grid-cols-4">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72]">Guest</div>
            <div className="mt-0.5 font-semibold text-[#1E1915]">{voucher.guestName}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72]">
              {isRoom ? 'Room(s)' : 'Hall'}
            </div>
            <div className="mt-0.5 font-semibold text-[#1E1915]">
              {isRoom ? roomList || '--' : voucher.hallName || '--'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72]">
              {isRoom ? 'Check-In' : 'Event Date'}
            </div>
            <div className="mt-0.5 font-semibold text-[#1E1915] tabular-nums">
              {fmtDate(voucher.checkInDate)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72]">
              {isRoom ? 'Check-Out' : 'Shift'}
            </div>
            <div className="mt-0.5 font-semibold text-[#1E1915] tabular-nums">
              {isRoom ? fmtDate(voucher.checkOutDate) : getShiftLabel(voucher.shift)}
            </div>
          </div>
        </div>

        <div className="space-y-5 p-5 text-xs">
          {/* Room / Hall Line Items */}
          {isRoom && gst ? (
            <>
              <section className="space-y-2">
                <div className="flex items-baseline justify-between border-b border-[#E5DDD0] pb-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#1E1915]">
                    Room Stay Charges
                  </h3>
                  <span className="text-[10px] font-medium text-[#6A5F55]">Incl. 5% GST</span>
                </div>
                <div className="divide-y divide-[#F0EAE0]">
                  {(voucher.roomStays ?? []).map((rs) => (
                    <div key={rs.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1E1915]">Room {rs.roomNumber}</div>
                        <div className="text-[11px] text-[#6A5F55] tabular-nums">
                          {fmtDate(rs.stayDate)} → {fmtDate(addOneDayIso(rs.stayDate))}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-semibold text-[#1E1915]">₹{fmtInr(rs.baseRateExGst)}</div>
                        <div className="text-[10px] text-[#8A7E72]">Base</div>
                      </div>
                    </div>
                  ))}
                  {(voucher.extraBedRate ?? 0) > 0 && (
                    <div className="flex items-center justify-between gap-2 py-2">
                      <div className="font-semibold text-[#1E1915]">Extra Bed</div>
                      <div className="font-semibold text-[#1E1915] tabular-nums">
                        ₹{fmtInr((voucher.extraBedRate ?? 0) / 1.05)}
                      </div>
                    </div>
                  )}
                </div>
                <div className="rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 space-y-1 text-[11px] tabular-nums">
                  <div className="flex justify-between text-[#4E453D]">
                    <span>Base Amount</span>
                    <span>₹{fmtInr(gst.roomBaseExGst)}</span>
                  </div>
                  <div className="flex justify-between text-[#6A5F55]">
                    <span>CGST (2.5%)</span>
                    <span>₹{fmtInr(gst.roomCgst)}</span>
                  </div>
                  <div className="flex justify-between text-[#6A5F55]">
                    <span>SGST (2.5%)</span>
                    <span>₹{fmtInr(gst.roomSgst)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#E5DDD0] pt-1 font-bold text-[#1E1915]">
                    <span>Room Subtotal</span>
                    <span>₹{fmtInr(gst.roomGross)}</span>
                  </div>
                </div>
              </section>

              {/* Food / KOT Charges */}
              <section className="space-y-2">
                <div className="flex items-baseline justify-between border-b border-[#E5DDD0] pb-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#1E1915]">
                    Dining &amp; Room Service
                  </h3>
                  <span className="text-[10px] font-medium text-[#6A5F55]">Incl. 5% GST</span>
                </div>
                {foodItems.length > 0 ? (
                  <>
                    <div className="divide-y divide-[#F0EAE0]">
                      {foodItems.map((item) => (
                        <div key={item.id} className="flex items-start justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#1E1915]">
                              {item.quantity}× {item.description}
                            </div>
                            <div className="text-[11px] text-[#8A7E72] tabular-nums">
                              {fmtDate(item.createdAt)}
                              {item.roomNumber ? ` · Room ${item.roomNumber}` : ''}
                            </div>
                          </div>
                          <div className="shrink-0 font-semibold text-[#1E1915] tabular-nums">
                            ₹{fmtInr(item.baseAmount)}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 space-y-1 text-[11px] tabular-nums">
                      <div className="flex justify-between text-[#4E453D]">
                        <span>Food Base Amount</span>
                        <span>₹{fmtInr(gst.foodBaseExGst)}</span>
                      </div>
                      <div className="flex justify-between text-[#6A5F55]">
                        <span>CGST (2.5%)</span>
                        <span>₹{fmtInr(gst.foodCgst)}</span>
                      </div>
                      <div className="flex justify-between text-[#6A5F55]">
                        <span>SGST (2.5%)</span>
                        <span>₹{fmtInr(gst.foodSgst)}</span>
                      </div>
                      <div className="flex justify-between border-t border-[#E5DDD0] pt-1 font-bold text-[#1E1915]">
                        <span>Food Subtotal</span>
                        <span>₹{fmtInr(gst.foodTotal)}</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="py-1 text-[11px] text-[#8A7E72]">No food orders added yet.</p>
                )}
              </section>

              {/* Misc Charges (No GST) */}
              {miscItems.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-baseline justify-between border-b border-[#E5DDD0] pb-1.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#1E1915]">
                      Miscellaneous Charges
                    </h3>
                    <span className="text-[10px] font-medium text-[#6A5F55]">No GST</span>
                  </div>
                  <div className="divide-y divide-[#F0EAE0]">
                    {miscItems.map((item) => (
                      <div key={item.id} className="flex items-start justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <div className="font-medium text-[#1E1915]">{item.description}</div>
                          <div className="text-[11px] text-[#8A7E72]">{fmtDate(item.createdAt)}</div>
                        </div>
                        <div className="shrink-0 font-semibold text-[#1E1915] tabular-nums">
                          ₹{fmtInr(item.totalAmount)}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between rounded-xl bg-[#FAF7F2] px-3.5 py-2 text-[11px] font-bold text-[#1E1915] tabular-nums">
                    <span>Misc Total (No GST)</span>
                    <span>₹{fmtInr(gst.miscTotal)}</span>
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="space-y-2">
              <div className="border-b border-[#E5DDD0] pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E1915]">
                Banquet / Hall Charges
              </div>
              <div className="flex items-center justify-between py-2">
                <div>
                  <div className="font-semibold text-[#1E1915]">{voucher.hallName}</div>
                  <div className="text-[11px] text-[#6A5F55]">
                    {voucher.typeOfFunction} · {getShiftLabel(voucher.shift)} ({voucher.checkInTime} –{' '}
                    {voucher.checkOutTime})
                  </div>
                </div>
                <div className="font-bold text-[#1E1915] tabular-nums">
                  ₹{fmtInr(voucher.totalAmount)}
                </div>
              </div>
            </section>
          )}

          {/* Payments History */}
          <section className="space-y-2">
            <div className="border-b border-[#E5DDD0] pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E1915]">
              Payments Received
            </div>
            {voucher.payments.length > 0 ? (
              <div className="divide-y divide-[#F0EAE0]">
                {voucher.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1F4D36]">
                        {p.txnType} {p.isAdvance ? '· Advance' : '· Settlement'}
                      </div>
                      <div className="text-[11px] text-[#8A7E72] tabular-nums">
                        {fmtDateTime(p.paidAt)}
                        {p.notes ? ` · ${p.notes}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 font-bold text-[#1F4D36] tabular-nums">
                      − ₹{fmtInr(p.amount)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-1 text-[11px] text-[#8A7E72]">No payments recorded yet.</p>
            )}
          </section>

          {/* Grand Total Summary */}
          <section className="rounded-xl border border-[#D8CBB8] bg-[#FAF7F2] p-4 space-y-2 tabular-nums">
            {gst && gst.discountAmount > 0 && (
              <div className="flex justify-between text-[#1F4D36]">
                <span>Discount Applied</span>
                <span className="font-semibold">− ₹{fmtInr(gst.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-[#1E1915]">
              <span>Total Bill Amount</span>
              <span>₹{fmtInr(voucher.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-[#1F4D36] font-semibold">
              <span>Total Paid</span>
              <span>₹{fmtInr(voucher.paidAmount)}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-[#D8CBB8] pt-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#1E1915]">
                {voucher.extraPaid > 0 ? 'Extra Advance Paid' : 'Balance Payable'}
              </span>
              <span
                className={`text-lg font-extrabold ${
                  voucher.balancePayable > 0.01
                    ? 'text-[#8C2D2D]'
                    : voucher.extraPaid > 0.01
                      ? 'text-[#1F4D36]'
                      : 'text-[#1E1915]'
                }`}
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                ₹{fmtInr(voucher.extraPaid > 0 ? voucher.extraPaid : voucher.balancePayable)}
              </span>
            </div>
            <div className="text-right text-[11px] italic text-[#6A5F55]">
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

  // Sync URL query params with state smoothly
  useEffect(() => {
    const t = searchParams.get('tab');
    const bid = searchParams.get('bill');
    if (t === 'bills') setTab('bills');
    else setTab('profile');
    setSelectedBillId(bid);
  }, [searchParams]);

  // Privacy: prevent search indexing & referrer leakage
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

  // Isolated real-time Socket.IO sync strictly scoped to THIS guest's portalCode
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
      <div className="min-h-screen bg-[#F6F2EB] flex flex-col items-center justify-center p-6 text-center">
        <img
          src="/motel-divine-crest.png"
          alt="Motel Divine"
          className="h-12 w-12 object-contain opacity-90 mb-3 animate-pulse"
        />
        <p className="text-sm font-medium text-[#6A5F55]">Loading your guest profile…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F6F2EB] flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <img src="/motel-divine-crest.png" alt="Motel Divine" className="h-12 w-12 mb-3 object-contain" />
          <h1
            className="text-xl font-bold text-[#1E1915]"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            Guest Link Unavailable
          </h1>
          <p className="mt-1.5 max-w-xs text-xs text-[#6A5F55]">
            {error || 'This link may be incorrect or no longer active. Please contact reception.'}
          </p>
          <a
            href="tel:+919319621542"
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1E1915] px-5 py-2.5 text-xs font-semibold text-[#FFFDFA]"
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

  return (
    <div className="min-h-screen bg-[#F6F2EB] text-[#1E1915] flex flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]">
      {/* Minimal Editorial Top Header */}
      <header className="no-print sticky top-0 z-20 border-b border-[#E5DDD0] bg-[#FFFDFA]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-4">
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
              <div
                className="truncate text-[14px] font-bold tracking-tight text-[#1E1915]"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                Motel Divine
              </div>
              <div className="text-[10px] font-medium tracking-wider uppercase text-[#7A4E2D]">
                Guest Portal
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                syncFlash
                  ? 'border-[#1F4D36] bg-[#E8F3EC] text-[#1F4D36]'
                  : liveConnected
                    ? 'border-[#D7CFC2] bg-[#FAF7F2] text-[#1F4D36]'
                    : 'border-[#E5DDD0] bg-[#FAF7F2] text-[#8A7E72]'
              }`}
              title="Automatically synced with Motel Divine front desk"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveConnected ? 'bg-[#1F4D36]' : 'bg-[#B0A495]'
                }`}
              />
              {syncFlash ? 'Updated' : liveConnected ? 'Live' : 'Synced'}
            </span>
            <a
              href={`tel:+91${property.primaryPhone}`}
              aria-label="Call Reception"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#DCD3C4] bg-[#FFFDFA] text-[#1E1915] hover:bg-[#F3EDE3]"
            >
              <Phone className="h-4 w-4" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5 space-y-5">
        {tab === 'profile' ? (
          <>
            {/* Guest Profile Card */}
            <section className="overflow-hidden rounded-2xl border border-[#DCD3C4] bg-[#FFFDFA] shadow-[0_1px_3px_rgba(30,25,21,0.04)]">
              <div className="p-5 flex items-center gap-4">
                {profile.facePhotoUrl ? (
                  <img
                    src={profile.facePhotoUrl}
                    alt={profile.fullName}
                    className="h-18 w-18 shrink-0 rounded-full object-cover border-2 border-[#E5DDD0] bg-[#F3EDE3]"
                  />
                ) : (
                  <div
                    className="h-18 w-18 shrink-0 rounded-full bg-[#34251E] text-[#F7F3EC] flex items-center justify-center text-xl font-bold tracking-wide"
                    style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                  >
                    {initials}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <h1
                    className="text-xl font-bold leading-snug text-[#1E1915] break-words"
                    style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                  >
                    {profile.fullName}
                  </h1>
                  {profile.company && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-[#6A5F55]">
                      <Building2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">{profile.company}</span>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {profile.idVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#B7D6C2] bg-[#E8F3EC] px-2 py-0.5 text-[10px] font-semibold text-[#1F4D36]">
                        <ShieldCheck className="h-3 w-3" />
                        ID Verified{profile.idMasked ? ` · ${profile.idMasked}` : ''}
                      </span>
                    )}
                    {profile.memberSince && (
                      <span className="text-[11px] text-[#8A7E72]">
                        Guest since {new Date(profile.memberSince).getFullYear()}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Balance Strip */}
              <div className="border-t border-[#E5DDD0] bg-[#FAF7F2] px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center border ${
                      bal < 0
                        ? 'bg-[#FBEAEA] border-[#E5BABA] text-[#8C2D2D]'
                        : bal > 0
                          ? 'bg-[#E8F3EC] border-[#B7D6C2] text-[#1F4D36]'
                          : 'bg-[#FFFDFA] border-[#DCD3C4] text-[#6A5F55]'
                    }`}
                  >
                    <Wallet className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A7E72]">
                      Account Balance
                    </div>
                    <div className="text-xs font-medium text-[#4E453D]">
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
                    bal < 0 ? 'text-[#8C2D2D]' : bal > 0 ? 'text-[#1F4D36]' : 'text-[#1E1915]'
                  }`}
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  {bal > 0 ? '+' : bal < 0 ? '−' : ''}₹{fmtInr(Math.abs(bal))}
                </div>
              </div>

              {/* Stats & Contact Details */}
              <div className="grid grid-cols-3 divide-x divide-[#E5DDD0] border-t border-[#E5DDD0] text-center">
                <div className="py-2.5">
                  <div className="text-base font-bold text-[#1E1915] tabular-nums">
                    {profile.totalStays ?? 0}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-[#8A7E72]">Stays</div>
                </div>
                <div className="py-2.5">
                  <div className="text-base font-bold text-[#1E1915] tabular-nums">
                    {profile.totalEvents ?? 0}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-[#8A7E72]">Events</div>
                </div>
                <div className="py-2.5">
                  <div className="text-base font-bold text-[#1E1915] tabular-nums">
                    {vouchers.length}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-[#8A7E72]">Vouchers</div>
                </div>
              </div>

              {(profile.mobileNumber || profile.email || profile.address) && (
                <div className="border-t border-[#E5DDD0] px-5 py-3.5 space-y-2 text-xs text-[#4E453D]">
                  {profile.mobileNumber && (
                    <div className="flex items-center gap-2.5">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#8A7E72]" />
                      <span className="tabular-nums font-medium">{profile.mobileNumber}</span>
                    </div>
                  )}
                  {profile.email && (
                    <div className="flex items-center gap-2.5">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#8A7E72]" />
                      <span className="truncate">{profile.email}</span>
                    </div>
                  )}
                  {profile.address && (
                    <div className="flex items-start gap-2.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#8A7E72]" />
                      <span className="leading-relaxed">{profile.address}</span>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Booking Vouchers Section (Newest / Active Stay on Top) */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between px-0.5">
                <h2
                  className="text-lg font-bold text-[#1E1915]"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  Booking Vouchers
                </h2>
                <span className="text-[11px] font-medium text-[#8A7E72]">
                  Latest on top
                </span>
              </div>

              {vouchers.length === 0 ? (
                <div className="rounded-2xl border border-[#DCD3C4] bg-[#FFFDFA] p-6 text-center text-xs text-[#6A5F55]">
                  No bookings recorded yet for this profile.
                </div>
              ) : (
                <div className="space-y-3">
                  {vouchers.map((v) => {
                    const meta = getStatusMeta(v.status);
                    const isRoom = v.kind === 'ROOM';
                    const titleLabel = isRoom
                      ? v.rooms && v.rooms.length > 0
                        ? `Room ${v.rooms.map((r) => r.roomNumber).join(', ')}`
                        : 'Room Reservation'
                      : v.hallName || 'Banquet Hall';

                    return (
                      <article
                        key={`${v.kind}-${v.id}`}
                        className="relative overflow-hidden rounded-2xl border border-[#DCD3C4] bg-[#FFFDFA] shadow-[0_1px_2px_rgba(30,25,21,0.04)]"
                        style={{ borderLeftWidth: '4px', borderLeftColor: meta.accentColor }}
                      >
                        <div className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A4E2D] bg-[#FAF0E1] px-2 py-0.5 rounded border border-[#E6D0B1]">
                                  {v.bvSlug || 'Voucher'}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                                {v.isCurrent && (
                                  <span className="text-[10px] font-semibold text-[#1F4D36]">
                                    • Current Stay
                                  </span>
                                )}
                              </div>
                              <h3
                                className="mt-1.5 text-base font-bold text-[#1E1915]"
                                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                              >
                                {titleLabel}
                              </h3>
                              <p className="text-[11px] text-[#6A5F55]">
                                {isRoom
                                  ? `${v.rooms?.[0]?.categoryName || v.source} · ${getMealPlanLabel(v.mealPlan)}`
                                  : `${v.typeOfFunction || 'Event'} · ${getShiftLabel(v.shift)}`}
                              </p>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <div className="text-[10px] uppercase tracking-wider text-[#8A7E72]">
                                Total
                              </div>
                              <div className="text-sm font-bold text-[#1E1915]">
                                ₹{fmtInr(v.totalAmount)}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-dashed border-[#E2D9C9] py-2 text-[11px] text-[#4E453D] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-[#8A7E72]" />
                              {fmtDate(v.checkInDate)}
                              {isRoom ? ` → ${fmtDate(v.checkOutDate)}` : ''}
                            </span>
                            <span className="text-[#1F4D36] font-semibold">
                              Paid: ₹{fmtInr(v.paidAmount)}
                            </span>
                            {v.balancePayable > 0.01 && (
                              <span className="text-[#8C2D2D] font-semibold">
                                Due: ₹{fmtInr(v.balancePayable)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {v.bvSlug && (
                              <button
                                type="button"
                                onClick={() => navigate(`/guest/${portalCode}/${v.bvSlug}`)}
                                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCD3C4] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1E1915] hover:bg-[#EFE8DB] cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5 text-[#7A4E2D]" />
                                Open Voucher
                              </button>
                            )}
                            {v.hasBill ? (
                              <button
                                type="button"
                                onClick={() => switchTab('bills', v.id)}
                                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E1915] px-3 py-2 text-xs font-semibold text-[#FFFDFA] hover:bg-[#352C25] cursor-pointer"
                              >
                                <ReceiptText className="h-3.5 w-3.5" />
                                {v.isCurrent ? 'Live Bill' : 'View Bill'}
                              </button>
                            ) : (
                              <span className="flex-1 min-h-[40px] inline-flex items-center justify-center rounded-xl border border-dashed border-[#DCD3C4] px-3 py-2 text-[11px] font-medium text-[#8A7E72] text-center">
                                Bill available after check-in
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Quick Hotel Actions & Essentials */}
            <section className="rounded-2xl border border-[#DCD3C4] bg-[#FFFDFA] p-4 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A5F55]">
                Hotel Concierge &amp; Quick Links
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <a
                  href={`tel:+91${property.primaryPhone}`}
                  className="flex min-h-[44px] items-center justify-between rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Phone className="h-4 w-4 text-[#7A4E2D]" /> Reception
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#8A7E72]" />
                </a>
                <a
                  href={property.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[44px] items-center justify-between rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#7A4E2D]" /> Directions
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#8A7E72]" />
                </a>
                <Link
                  to="/motelmenu"
                  className="flex min-h-[44px] items-center justify-between rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span className="inline-flex items-center gap-2">
                    <UtensilsCrossed className="h-4 w-4 text-[#7A4E2D]" /> Food Menu
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#8A7E72]" />
                </Link>
                <a
                  href={property.whatsappCatalogUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[44px] items-center justify-between rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 font-semibold text-[#1E1915] hover:bg-[#EFE8DB]"
                >
                  <span className="inline-flex items-center gap-2">
                    <ArrowRight className="h-4 w-4 text-[#1F4D36]" /> Catalog
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#8A7E72]" />
                </a>
              </div>

              <details className="pt-1 border-t border-[#F0EAE0] text-xs text-[#4E453D]">
                <summary className="flex min-h-[38px] cursor-pointer list-none items-center justify-between font-semibold text-[#1E1915]">
                  <span>Hotel Policies &amp; Nearby Distances</span>
                  <ChevronDown className="h-4 w-4 text-[#8A7E72]" />
                </summary>
                <div className="pt-2 space-y-3 text-[11px] leading-relaxed">
                  <ul className="list-disc pl-4 space-y-1">
                    {property.policies.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                  <div className="grid grid-cols-2 gap-1.5 border-t border-[#F0EAE0] pt-2">
                    {property.distances.map((d) => (
                      <div key={d.label} className="flex justify-between gap-2 text-[11px]">
                        <span className="text-[#6A5F55]">{d.label}</span>
                        <span className="font-semibold text-[#1E1915] shrink-0">{d.dist}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </details>
            </section>
          </>
        ) : (
          /* Bills View (Accessible from Bottom Bar) */
          activeBill ? (
            <LiveBillDetail voucher={activeBill} onBack={() => switchTab('bills', null)} />
          ) : (
            <section className="space-y-4">
              <div>
                <h1
                  className="text-xl font-bold text-[#1E1915]"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  Stays &amp; Bills
                </h1>
                <p className="mt-0.5 text-xs text-[#6A5F55]">
                  Tap any checked-in or past stay to inspect the live itemized GST bill.
                </p>
              </div>

              {bills.length === 0 ? (
                <div className="rounded-2xl border border-[#DCD3C4] bg-[#FFFDFA] p-8 text-center space-y-2">
                  <ReceiptText className="mx-auto h-7 w-7 text-[#8A7E72]" />
                  <p className="text-sm font-semibold text-[#1E1915]">No Bills Available Yet</p>
                  <p className="text-xs text-[#6A5F55]">
                    Your live itemized bill appears automatically once you check in.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchTab('profile', null)}
                    className="mt-2 inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#1E1915] px-4 py-2 text-xs font-semibold text-[#FFFDFA] cursor-pointer"
                  >
                    View Booking Vouchers
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {bills.map((b) => {
                    const meta = getStatusMeta(b.status);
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
                        className="w-full text-left rounded-2xl border border-[#DCD3C4] bg-[#FFFDFA] p-4 hover:bg-[#FAF7F2] transition cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                            >
                              {b.isCurrent ? 'Ongoing · Live Bill' : 'Completed'}
                            </span>
                            {b.bvSlug && (
                              <span className="font-mono text-[10px] font-bold uppercase text-[#7A4E2D]">
                                {b.bvSlug}
                              </span>
                            )}
                          </div>
                          <div
                            className="text-base font-bold text-[#1E1915]"
                            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                          >
                            {titleLabel}
                          </div>
                          <div className="text-[11px] text-[#6A5F55] tabular-nums">
                            {fmtDate(b.checkInDate)}
                            {isRoom ? ` → ${fmtDate(b.checkOutDate)}` : ` · ${getShiftLabel(b.shift)}`}
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums space-y-0.5">
                          <div className="text-sm font-extrabold text-[#1E1915]">
                            ₹{fmtInr(b.totalAmount)}
                          </div>
                          {b.balancePayable > 0.01 ? (
                            <div className="text-[11px] font-semibold text-[#8C2D2D]">
                              Due ₹{fmtInr(b.balancePayable)}
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F4D36]">
                              <CheckCircle2 className="h-3 w-3" /> Paid
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )
        )}
      </main>

      <GuestFooter />

      {/* Mobile-First Bottom Navigation Bar (safe-area aware for WhatsApp in-app browser & phones) */}
      <nav
        aria-label="Guest Portal Navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-30 border-t border-[#DCD3C4] bg-[#FFFDFA]/98 backdrop-blur-sm"
        style={{ paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto grid max-w-2xl grid-cols-3 pt-1">
          <button
            type="button"
            onClick={() => switchTab('profile', null)}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer transition ${
              tab === 'profile' ? 'text-[#7A4E2D]' : 'text-[#8A7E72] hover:text-[#1E1915]'
            }`}
          >
            <User className={`h-5 w-5 ${tab === 'profile' ? 'stroke-[2.4]' : ''}`} />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('bills', null)}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer transition ${
              tab === 'bills' ? 'text-[#7A4E2D]' : 'text-[#8A7E72] hover:text-[#1E1915]'
            }`}
          >
            <span className="relative">
              <ReceiptText className={`h-5 w-5 ${tab === 'bills' ? 'stroke-[2.4]' : ''}`} />
              {bills.length > 0 && (
                <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 rounded-full bg-[#34251E] px-1 text-[9px] font-bold text-[#F7F3EC] flex items-center justify-center">
                  {bills.length}
                </span>
              )}
            </span>
            <span>Bills</span>
          </button>

          <Link
            to="/motelmenu"
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#8A7E72] hover:text-[#1E1915]"
          >
            <UtensilsCrossed className="h-5 w-5" />
            <span>Menu</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
