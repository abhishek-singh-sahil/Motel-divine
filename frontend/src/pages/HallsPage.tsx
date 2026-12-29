import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PartyPopper, Search, X } from 'lucide-react';
import { formatBalanceLabel, useCustomerBalance } from '../hooks/useCustomerBalance';
import GuestPortalShareButton from '../components/GuestPortalShareButton';
import { apiFetch } from '../services/apiClient';
import { formatDateDDMMMYYYY } from '../utils/dates';
import { PAYMENT_MODES } from '../types';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const FUNCTION_TYPES = [
  'Others',
  'Birthday Party',
  'Wedding',
  'Reception',
  'Sagai',
  'Seminar',
  'Meeting Only',
  'Meeting WithMeals',
  'IIT Student Party',
  'Get Together Party',
  'Cocktail Party',
];

const SHIFT_LABEL: Record<'FIRST' | 'SECOND' | 'THIRD', string> = {
  FIRST: 'First Shift',
  SECOND: 'Second Shift',
  THIRD: 'Third Shift',
};

interface SelectedHallSlot {
  hallId: string;
  hallName: string;
  shift: 'FIRST' | 'SECOND' | 'THIRD';
  rate: number;
}

export default function HallsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const initialSlots = useMemo<SelectedHallSlot[]>(() => {
    const raw = params.get('slots');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch {
        // ignore invalid JSON
      }
    }
    return [];
  }, [params]);

  const initialDate = params.get('date') || todayStr();
  const focusBookingId = params.get('bookingId') || '';

  const [tab, setTab] = useState<'BOOK' | 'PARTY' | 'PLANS'>(
    initialSlots.length > 0 ? 'BOOK' : 'PARTY',
  );

  // Booking Person Information
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [company, setCompany] = useState('');
  const [address, setAddress] = useState('');
  const [instructions, setInstructions] = useState('');
  const [printoutRemarks, setPrintoutRemarks] = useState('');
  const [customerBalance, setCustomerBalance] = useState(0);
  const [showCustSearch, setShowCustSearch] = useState(false);
  const [custQuery, setCustQuery] = useState('');

  // Hall Booking Detail
  const [fallbackHallId, setFallbackHallId] = useState('');
  const [fallbackShift, setFallbackShift] = useState<'FIRST' | 'SECOND' | 'THIRD'>('FIRST');
  const [functionDate, setFunctionDate] = useState(initialDate);
  const [typeOfFunction, setTypeOfFunction] = useState('Others');
  const [minGuaranteedAmount, setMinGuaranteedAmount] = useState(
    initialSlots.reduce((sum, s) => sum + (s.rate || 0), 0) || 2000,
  );

  const [startHour, setStartHour] = useState('12');
  const [startMin, setStartMin] = useState('00');
  const [startMer, setStartMer] = useState<'AM' | 'PM'>('PM');
  const [endHour, setEndHour] = useState('04');
  const [endMin, setEndMin] = useState('00');
  const [endMer, setEndMer] = useState<'AM' | 'PM'>('PM');

  const [advanceAmount, setAdvanceAmount] = useState(0);
  const [paymentTxnType, setPaymentTxnType] = useState('Cash');
  const [usePreviousBalance, setUsePreviousBalance] = useState(false);
  const [instructionFileName, setInstructionFileName] = useState('');
  const [instructionFileUrl, setInstructionFileUrl] = useState('');
  const [slipFileName, setSlipFileName] = useState('');
  const [slipFileUrl, setSlipFileUrl] = useState('');
  const [uploadingHallFile, setUploadingHallFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const uploadHallAttachment = async (
    file: File,
    kind: 'instruction' | 'slip',
  ) => {
    setUploadingHallFile(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'halls');
      const res = await apiFetch<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: fd,
      });
      if (kind === 'instruction') {
        setInstructionFileName(file.name);
        setInstructionFileUrl(res.url);
      } else {
        setSlipFileName(file.name);
        setSlipFileUrl(res.url);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'File upload failed');
    } finally {
      setUploadingHallFile(false);
    }
  };

  const { data: hallsData } = useQuery({
    queryKey: ['halls'],
    queryFn: () =>
      apiFetch<{ halls: { id: string; name: string; rate: number }[] }>('/api/halls/halls'),
  });

  const { data: customersData } = useQuery({
    queryKey: ['crm-customers-hall'],
    queryFn: () =>
      apiFetch<{
        customers: {
          id: string;
          fullName: string;
          mobileNumber: string;
          email: string;
          company: string;
          address: string;
          previousBalance: number;
        }[];
      }>('/api/crm/customers'),
    enabled: showCustSearch,
  });

  const { balance: livePhoneBalance, loading: liveBalLoading } =
    useCustomerBalance(customerMobile);

  useEffect(() => {
    setCustomerBalance(livePhoneBalance);
  }, [livePhoneBalance]);

  const { data: bookingsData, refetch: refetchBookings } = useQuery({
    queryKey: ['hall-bookings'],
    queryFn: () =>
      apiFetch<{
        bookings: {
          id: string;
          functionDate: string;
          shift: 'FIRST' | 'SECOND' | 'THIRD';
          typeOfFunction: string;
          startTime: string;
          endTime: string;
          customerName: string;
          customerMobile: string;
          minGuaranteedAmount: number;
          paidAmount: number;
          status: string;
          hall: { id: string; name: string };
        }[];
      }>('/api/halls/bookings'),
  });

  const { data: plansData } = useQuery({
    queryKey: ['party-plans'],
    queryFn: () =>
      apiFetch<{ plans: { id: string; name: string; costPerHead: number; description: string }[] }>(
        '/api/halls/party-plans',
      ),
  });

  const resetPersonForm = () => {
    setCustomerName('');
    setCustomerMobile('');
    setCustomerEmail('');
    setCompany('');
    setAddress('');
    setInstructions('');
    setPrintoutRemarks('');
    setCustomerBalance(0);
  };

  const handleBookHall = async (e: React.FormEvent) => {
    e.preventDefault();
    const slotsToBook: SelectedHallSlot[] =
      initialSlots.length > 0
        ? initialSlots
        : (() => {
            const h = hallsData?.halls.find((x) => x.id === fallbackHallId) || hallsData?.halls[0];
            return h
              ? [{ hallId: h.id, hallName: h.name, shift: fallbackShift, rate: h.rate }]
              : [];
          })();

    if (slotsToBook.length === 0) return;

    setSubmitting(true);
    try {
      const startTime = `${startHour.padStart(2, '0')}:${startMin.padStart(2, '0')} ${startMer}`;
      const endTime = `${endHour.padStart(2, '0')}:${endMin.padStart(2, '0')} ${endMer}`;
      const perSlotAmount = minGuaranteedAmount / slotsToBook.length;
      const perSlotAdvance = advanceAmount / slotsToBook.length;
      const extraNote = [
        instructions.trim(),
        instructionFileUrl
          ? `[Instruction File: ${instructionFileName || 'attachment'} | ${instructionFileUrl}]`
          : '',
        slipFileUrl ? `[Slip: ${slipFileName || 'slip'} | ${slipFileUrl}]` : '',
        usePreviousBalance ? '[Used Previous Balance]' : '',
      ]
        .filter(Boolean)
        .join(' | ');

      await Promise.all(
        slotsToBook.map((slot, idx) =>
          apiFetch('/api/halls/bookings', {
            method: 'POST',
            body: JSON.stringify({
              hallId: slot.hallId,
              functionDate,
              shift: slot.shift,
              typeOfFunction,
              minGuaranteedAmount: perSlotAmount,
              startTime,
              endTime,
              customerName,
              customerMobile,
              customerEmail,
              company,
              address,
              instructions: extraNote,
              printoutRemarks,
              advanceAmount: perSlotAdvance,
              paymentTxnType,
              usePreviousBalance: idx === 0 && usePreviousBalance,
            }),
          }),
        ),
      );

      await refetchBookings();
      navigate('/home');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Hall booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckIn = async (id: string) => {
    await apiFetch(`/api/halls/bookings/${id}/check-in`, { method: 'POST' });
    await refetchBookings();
  };

  const handleCheckOut = async (id: string) => {
    await apiFetch(`/api/halls/bookings/${id}/check-out`, { method: 'POST' });
    await refetchBookings();
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm('Cancel this hall booking?')) return;
    await apiFetch(`/api/halls/bookings/${id}/cancel`, { method: 'POST' });
    await refetchBookings();
  };

  return (
    <div className="w-full space-y-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <PartyPopper className="w-5 h-5 text-emerald-700" />
          Halls &amp; Banquet Management
        </h1>

        <div className="flex gap-2 text-xs">
          {(['PARTY', 'BOOK', 'PLANS'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                tab === t
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t === 'PARTY' ? 'Party Bookings' : t === 'BOOK' ? 'Book Hall' : 'Party Plans'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'BOOK' && (
        <form onSubmit={handleBookHall} className="space-y-3 text-xs">
          {/* Card 1: Booking Person Information */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="bg-emerald-700 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm">Booking Person Information</span>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                <button
                  type="button"
                  onClick={resetPersonForm}
                  className="hover:underline cursor-pointer"
                >
                  Reset
                </button>
                <span className="opacity-60">|</span>
                <button
                  type="button"
                  onClick={() => setShowCustSearch(true)}
                  className="hover:underline cursor-pointer"
                >
                  Search Customer
                </button>
                <span className="opacity-60">|</span>
                <span
                  className={`px-2 py-0.5 rounded font-bold bg-white/90 ${
                    customerBalance > 0
                      ? 'text-emerald-700'
                      : customerBalance < 0
                        ? 'text-rose-700'
                        : 'text-slate-700'
                  }`}
                >
                  Balance: {liveBalLoading ? '...' : formatBalanceLabel(customerBalance)}
                </span>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Booking Person Full Name *
                </label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter full name..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-amber-50/70 font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Booking Person Mobile No
                </label>
                <input
                  value={customerMobile}
                  onChange={(e) => setCustomerMobile(e.target.value)}
                  placeholder="Mobile number..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="Email address..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company</label>
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Company name..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Address</label>
                <textarea
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Guest address..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Instructions</label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Hall instructions..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Inclusions / Remarks (Printout)
                </label>
                <textarea
                  rows={3}
                  value={printoutRemarks}
                  onChange={(e) => setPrintoutRemarks(e.target.value)}
                  placeholder="Printout inclusions..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Hall Booking Detail */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="bg-emerald-700 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm">Hall Booking Detail</span>
              <span className="font-bold text-xs bg-white/15 px-2.5 py-0.5 rounded">
                Booking Date - {formatDateDDMMMYYYY(functionDate)}
              </span>
            </div>

            <div className="p-5 space-y-5">
              {/* Row 1: Hall, Function Date, Type of Function, Min Guaranteed Bill */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-emerald-50/50 border border-emerald-200 rounded-lg p-3">
                <div>
                  <label className="block font-bold text-emerald-900 mb-1">Hall</label>
                  {initialSlots.length > 0 ? (
                    <div className="space-y-1">
                      {initialSlots.map((s) => (
                        <div
                          key={`${s.hallId}-${s.shift}`}
                          className="px-2.5 py-1 rounded bg-white border border-emerald-200 font-bold text-slate-800"
                        >
                          {s.hallName} ({SHIFT_LABEL[s.shift]})
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex gap-1.5">
                      <select
                        value={fallbackHallId || hallsData?.halls[0]?.id || ''}
                        onChange={(e) => setFallbackHallId(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                      >
                        {(hallsData?.halls ?? []).map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name} (₹{h.rate})
                          </option>
                        ))}
                      </select>
                      <select
                        value={fallbackShift}
                        onChange={(e) =>
                          setFallbackShift(e.target.value as 'FIRST' | 'SECOND' | 'THIRD')
                        }
                        className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="FIRST">First Shift</option>
                        <option value="SECOND">Second Shift</option>
                        <option value="THIRD">Third Shift</option>
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-emerald-900 mb-1">Function Date</label>
                  <input
                    type="date"
                    required
                    value={functionDate}
                    onChange={(e) => setFunctionDate(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-emerald-900 mb-1">Type of Function</label>
                  <select
                    value={typeOfFunction}
                    onChange={(e) => setTypeOfFunction(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {FUNCTION_TYPES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-emerald-900 mb-1">
                    Min Guaranteed Bill Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={minGuaranteedAmount}
                    onChange={(e) => setMinGuaranteedAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-bold"
                  />
                </div>
              </div>

              {/* Row 2: Start Time, End Time, Advance Payment, Transaction Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
                  <div className="flex items-center gap-1">
                    <select
                      value={startHour}
                      onChange={(e) => setStartHour(e.target.value)}
                      className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                    <span>:</span>
                    <select
                      value={startMin}
                      onChange={(e) => setStartMin(e.target.value)}
                      className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      {['00', '15', '30', '45'].map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <select
                      value={startMer}
                      onChange={(e) => setStartMer(e.target.value as 'AM' | 'PM')}
                      className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time</label>
                  <div className="flex items-center gap-1">
                    <select
                      value={endHour}
                      onChange={(e) => setEndHour(e.target.value)}
                      className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                    <span>:</span>
                    <select
                      value={endMin}
                      onChange={(e) => setEndMin(e.target.value)}
                      className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      {['00', '15', '30', '45'].map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <select
                      value={endMer}
                      onChange={(e) => setEndMer(e.target.value as 'AM' | 'PM')}
                      className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Advance Payment (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Transaction Type</label>
                  <select
                    value={paymentTxnType}
                    onChange={(e) => setPaymentTxnType(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3: Uploads & Use Previous Balance */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Instruction Email Upload
                  </label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    disabled={uploadingHallFile}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadHallAttachment(f, 'instruction');
                    }}
                    className="w-full text-[11px] file:mr-2 file:px-2.5 file:py-1 file:rounded file:border file:border-slate-300 file:bg-slate-50"
                  />
                  {instructionFileUrl && (
                    <a
                      href={instructionFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block mt-1 text-[10px] font-semibold text-emerald-700 hover:underline truncate max-w-full"
                    >
                      Uploaded: {instructionFileName}
                    </a>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Credit Card Slip / Cheque / Etc
                  </label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    disabled={uploadingHallFile}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadHallAttachment(f, 'slip');
                    }}
                    className="w-full text-[11px] file:mr-2 file:px-2.5 file:py-1 file:rounded file:border file:border-slate-300 file:bg-slate-50"
                  />
                  {slipFileUrl && (
                    <a
                      href={slipFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block mt-1 text-[10px] font-semibold text-emerald-700 hover:underline truncate max-w-full"
                    >
                      Uploaded: {slipFileName}
                    </a>
                  )}
                </div>
                <label className="flex items-center gap-2 pt-4 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePreviousBalance}
                    onChange={(e) => setUsePreviousBalance(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  Use Previous Balance
                </label>
              </div>

              <div className="flex justify-center pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-10 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {tab === 'PARTY' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2.5 text-left">Hall</th>
                <th className="p-2.5 text-left">Date</th>
                <th className="p-2.5 text-left">Shift &amp; Time</th>
                <th className="p-2.5 text-left">Function</th>
                <th className="p-2.5 text-left">Guest</th>
                <th className="p-2.5 text-right">Min Bill</th>
                <th className="p-2.5 text-right">Advance</th>
                <th className="p-2.5 text-left">Status</th>
                <th className="p-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(bookingsData?.bookings ?? []).map((b) => (
                <tr
                  key={b.id}
                  className={`border-t border-slate-200 ${
                    focusBookingId === b.id ? 'bg-amber-50' : ''
                  }`}
                >
                  <td className="p-2.5 font-bold">{b.hall.name}</td>
                  <td className="p-2.5">{formatDateDDMMMYYYY(b.functionDate)}</td>
                  <td className="p-2.5">
                    {SHIFT_LABEL[b.shift] || b.shift} ({b.startTime} - {b.endTime})
                  </td>
                  <td className="p-2.5">{b.typeOfFunction}</td>
                  <td className="p-2.5">
                    {b.customerName} ({b.customerMobile || '--'})
                  </td>
                  <td className="p-2.5 text-right">₹{b.minGuaranteedAmount}</td>
                  <td className="p-2.5 text-right font-semibold text-emerald-700">₹{b.paidAmount}</td>
                  <td className="p-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        b.status === 'BOOKED'
                          ? 'bg-amber-100 text-amber-800'
                          : b.status === 'CHECKED_IN'
                            ? 'bg-pink-100 text-pink-800'
                            : b.status === 'CHECKED_OUT'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {b.status}
                    </span>
                  </td>
                  <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                    <GuestPortalShareButton
                      kind="hall"
                      targetId={b.id}
                      label="Voucher"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#d4c0a5] bg-[#f7f3ec] hover:bg-[#e8dcc8] text-[#34251e] text-[11px] font-bold cursor-pointer"
                    />
                    {b.status === 'BOOKED' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleCheckIn(b.id)}
                          className="text-emerald-700 font-bold hover:underline cursor-pointer"
                        >
                          Check In
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCancel(b.id)}
                          className="text-rose-600 font-semibold hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {b.status === 'CHECKED_IN' && (
                      <button
                        type="button"
                        onClick={() => void handleCheckOut(b.id)}
                        className="text-purple-700 font-bold hover:underline cursor-pointer"
                      >
                        Check Out
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {(bookingsData?.bookings ?? []).length === 0 && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-400">
                    No banquet hall bookings yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'PLANS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {(plansData?.plans ?? []).map((p) => (
            <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="font-bold text-slate-900">{p.name}</div>
              <div className="text-xl font-extrabold text-emerald-700">₹{p.costPerHead} / head</div>
              <p className="text-xs text-slate-500">{p.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* Customer Search Popup */}
      {showCustSearch && (
        <div className="no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-sm">Select Existing Customer</h3>
              <button
                type="button"
                onClick={() => setShowCustSearch(false)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#7c2d12] hover:bg-[#5c1d0c] text-white font-bold cursor-pointer"
              >
                Close <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
              <input
                type="text"
                placeholder="Search customer by name or mobile..."
                value={custQuery}
                onChange={(e) => setCustQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-full"
              />
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border rounded-lg">
              {(customersData?.customers ?? [])
                .filter((c) =>
                  `${c.fullName} ${c.mobileNumber}`
                    .toLowerCase()
                    .includes(custQuery.trim().toLowerCase()),
                )
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCustomerName(c.fullName);
                      setCustomerMobile(c.mobileNumber);
                      setCustomerEmail(c.email || '');
                      setCompany(c.company || '');
                      setAddress(c.address || '');
                      setCustomerBalance(c.previousBalance || 0);
                      setShowCustSearch(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-emerald-50 flex justify-between cursor-pointer"
                  >
                    <span className="font-semibold">{c.fullName}</span>
                    <span className="text-slate-500 flex items-center gap-2">
                      <span>{c.mobileNumber}</span>
                      {c.previousBalance !== 0 && (
                        <span
                          className={`font-bold ${
                            c.previousBalance > 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {formatBalanceLabel(c.previousBalance)}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
