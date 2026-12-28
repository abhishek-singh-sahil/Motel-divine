import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, Search, Trash2 } from 'lucide-react';
import { formatBalanceLabel, useCustomerBalance } from '../hooks/useCustomerBalance';
import { apiFetch } from '../services/apiClient';
import { BoldDatePicker } from '../components/BoldDatePicker';
import { formatDateDDMMMYYYY } from '../utils/dates';
import { BOOKING_SOURCES, MEAL_PLANS, PAYMENT_MODES } from '../types';

interface RoomRecord {
  id: string;
  roomNumber: string;
  roomType: string;
  categoryName: string;
  baseRate: number;
}

interface CustomerRecord {
  id: string;
  fullName: string;
  mobileNumber: string;
  email: string;
  company: string;
  address: string;
}

interface PerRoomRange {
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
}

function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function diffDays(startStr: string, endStr: string): number {
  const [y1, m1, d1] = startStr.split('-').map(Number);
  const [y2, m2, d2] = endStr.split('-').map(Number);
  const ms = Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1);
  return Math.max(0, Math.round(ms / 86_400_000));
}

function enumerateDates(startStr: string, endStr: string): string[] {
  const count = Math.max(1, diffDays(startStr, endStr));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(addDays(startStr, i));
  }
  return out;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Group exact (roomId, stayDate) slots from Room Booking Status into clean rows
 * (consecutive dates for the same room merge into one range row; non-consecutive become separate rows).
 */
function parseInitialRanges(
  slotsRaw: string,
  fallbackRoomIds: string[],
  fallbackIn: string,
  fallbackOut: string,
): PerRoomRange[] {
  if (!slotsRaw.trim()) {
    return fallbackRoomIds.map((roomId) => ({
      roomId,
      checkInDate: fallbackIn,
      checkOutDate: fallbackOut,
    }));
  }

  const byRoom = new Map<string, string[]>();
  const roomOrder: string[] = [];
  for (const part of slotsRaw.split(',')) {
    const [roomId, date] = part.split(':').map((s) => s.trim());
    if (!roomId || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) continue;
    if (!byRoom.has(roomId)) {
      byRoom.set(roomId, []);
      roomOrder.push(roomId);
    }
    const arr = byRoom.get(roomId)!;
    if (!arr.includes(date)) arr.push(date);
  }

  const ranges: PerRoomRange[] = [];
  for (const roomId of roomOrder) {
    const dates = byRoom.get(roomId)!.sort();
    let runStart = dates[0];
    let prev = dates[0];
    for (let i = 1; i < dates.length; i++) {
      if (dates[i] === addDays(prev, 1)) {
        prev = dates[i];
      } else {
        ranges.push({ roomId, checkInDate: runStart, checkOutDate: addDays(prev, 1) });
        runStart = dates[i];
        prev = dates[i];
      }
    }
    ranges.push({ roomId, checkInDate: runStart, checkOutDate: addDays(prev, 1) });
  }
  return ranges;
}

export default function BookRoomPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRooms = (params.get('rooms') || '').split(',').filter(Boolean);
  const initialDate = params.get('date') || todayStr();
  const initialOut = params.get('checkOut') || addDays(initialDate, 1);
  const slotsParam = params.get('slots') || '';
  const hasCustomSlots = slotsParam.trim().length > 0;

  const [roomRanges, setRoomRanges] = useState<PerRoomRange[]>(() =>
    parseInitialRanges(slotsParam, initialRooms, initialDate, initialOut),
  );
  const [usePerRoomDates, setUsePerRoomDates] = useState<boolean>(hasCustomSlots);
  const [source, setSource] = useState<string>(params.get('source') || 'SELF');
  const [bookedByName, setBookedByName] = useState(params.get('name') || '');
  const [bookedByMobile, setBookedByMobile] = useState(params.get('phone') || '');
  const [bookedByEmail, setBookedByEmail] = useState('');
  const [bookedByCompany, setBookedByCompany] = useState('');
  const [arrivalCustomerName, setArrivalCustomerName] = useState(params.get('name') || '');
  const [arrivalCustomerMobile, setArrivalCustomerMobile] = useState(params.get('phone') || '');
  const [address, setAddress] = useState('');
  const [instructions, setInstructions] = useState('');
  const [printoutRemarks, setPrintoutRemarks] = useState('');
  const [checkInDate, setCheckInDate] = useState(initialDate);
  const [checkOutDate, setCheckOutDate] = useState(initialOut);
  const nights = Math.max(1, diffDays(checkInDate, checkOutDate));

  const applyGlobalDates = (nextIn: string, nextOut: string) => {
    setCheckInDate(nextIn);
    setCheckOutDate(nextOut);
    setUsePerRoomDates(false);
    setRoomRanges((prev) => {
      // Collapse duplicate rows for the same room when switching back to uniform stay dates
      const seen = new Set<string>();
      const next: PerRoomRange[] = [];
      for (const r of prev) {
        if (seen.has(r.roomId)) continue;
        seen.add(r.roomId);
        next.push({ roomId: r.roomId, checkInDate: nextIn, checkOutDate: nextOut });
      }
      return next;
    });
  };

  const updateNights = (nextNights: number) => {
    const clamped = Math.max(1, Math.min(365, nextNights));
    applyGlobalDates(checkInDate, addDays(checkInDate, clamped));
  };

  const [checkInTime, setCheckInTime] = useState('12:00 PM');
  const [checkOutTime, setCheckOutTime] = useState('12:00 PM');
  const [mealPlan, setMealPlan] = useState<'EP' | 'CP' | 'MAP' | 'AP'>('EP');
  const [rateOverrides, setRateOverrides] = useState<Record<string, number>>({});
  const [advanceAmount, setAdvanceAmount] = useState(0);
  const [paymentTxnType, setPaymentTxnType] = useState('Cash');
  const [usePreviousBalance, setUsePreviousBalance] = useState(false);
  const [directCheckIn, setDirectCheckIn] = useState(false);

  const {
    balance: prevBalance,
    found: prevCustFound,
    loading: prevBalLoading,
  } = useCustomerBalance(bookedByMobile);
  const [customerSearch, setCustomerSearch] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: roomsData } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => apiFetch<{ rooms: RoomRecord[] }>('/api/admin/rooms'),
  });

  const { data: custData } = useQuery({
    queryKey: ['customer-quick-search', customerSearch],
    queryFn: () =>
      apiFetch<{ customers: CustomerRecord[] }>(
        `/api/crm/customers?search=${encodeURIComponent(customerSearch)}`,
      ),
    enabled: customerSearch.trim().length >= 2,
  });

  const roomMap = useMemo(
    () => new Map((roomsData?.rooms ?? []).map((r) => [r.id, r])),
    [roomsData?.rooms],
  );

  const selectedRoomIds = useMemo(
    () => Array.from(new Set(roomRanges.map((r) => r.roomId))),
    [roomRanges],
  );

  const toggleRoom = (id: string) => {
    setRoomRanges((prev) => {
      if (prev.some((x) => x.roomId === id)) {
        return prev.filter((x) => x.roomId !== id);
      }
      return [...prev, { roomId: id, checkInDate, checkOutDate }];
    });
  };

  const updateRowDate = (rowIdx: number, field: 'checkInDate' | 'checkOutDate', value: string) => {
    setUsePerRoomDates(true);
    setRoomRanges((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIdx) return row;
        if (field === 'checkInDate') {
          const rowNights = Math.max(1, diffDays(row.checkInDate, row.checkOutDate));
          const nextOut = value >= row.checkOutDate ? addDays(value, rowNights) : row.checkOutDate;
          return { ...row, checkInDate: value, checkOutDate: nextOut };
        }
        return {
          ...row,
          checkOutDate: value <= row.checkInDate ? addDays(row.checkInDate, 1) : value,
        };
      }),
    );
  };

  const removeRow = (rowIdx: number) => {
    setRoomRanges((prev) => prev.filter((_, idx) => idx !== rowIdx));
  };

  const applyCustomer = (c: CustomerRecord) => {
    setBookedByName(c.fullName);
    setBookedByMobile(c.mobileNumber);
    setBookedByEmail(c.email);
    setBookedByCompany(c.company);
    setArrivalCustomerName(c.fullName);
    setArrivalCustomerMobile(c.mobileNumber);
    setAddress(c.address);
    setCustomerSearch('');
  };

  const roomRowsWithMeta = useMemo(() => {
    return roomRanges
      .map((row, idx) => {
        const room = roomMap.get(row.roomId);
        if (!room) return null;
        const rowKey = `${row.roomId}__${row.checkInDate}__${idx}`;
        const rowNights = Math.max(1, diffDays(row.checkInDate, row.checkOutDate));
        const rate = rateOverrides[rowKey] ?? rateOverrides[row.roomId] ?? room.baseRate;
        return {
          ...row,
          idx,
          rowKey,
          room,
          rowNights,
          rate,
          rowTotal: rate * rowNights,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [roomRanges, roomMap, rateOverrides]);

  const totalRoomNights = roomRowsWithMeta.reduce((sum, r) => sum + r.rowNights, 0);
  const stayTotalAmount = roomRowsWithMeta.reduce((sum, r) => sum + r.rowTotal, 0);

  const submitBooking = async (autoCheckIn: boolean) => {
    setError('');
    if (selectedRoomIds.length === 0) {
      setError('Please select at least one room.');
      return;
    }
    setSubmitting(true);
    try {
      const roomSlots = roomRowsWithMeta.flatMap((row) =>
        enumerateDates(row.checkInDate, row.checkOutDate).map((stayDate) => ({
          roomId: row.roomId,
          stayDate,
          rateCharged: row.rate,
        })),
      );
      const minIn = roomRowsWithMeta.map((r) => r.checkInDate).sort()[0] || checkInDate;
      const maxOut = roomRowsWithMeta.map((r) => r.checkOutDate).sort().at(-1) || checkOutDate;

      const res = await apiFetch<{ booking: { id: string } }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomIds: selectedRoomIds,
          roomSlots: usePerRoomDates ? roomSlots : undefined,
          source,
          bookedByName,
          bookedByMobile,
          bookedByEmail,
          bookedByCompany,
          arrivalCustomerName: arrivalCustomerName || bookedByName,
          arrivalCustomerMobile: arrivalCustomerMobile || bookedByMobile,
          address,
          instructions,
          printoutRemarks,
          checkInDate: usePerRoomDates ? minIn : checkInDate,
          checkOutDate: usePerRoomDates ? maxOut : checkOutDate,
          checkInTime,
          checkOutTime,
          mealPlan,
          rateOverrides,
          advanceAmount,
          paymentTxnType,
          usePreviousBalance,
          directCheckIn: autoCheckIn || directCheckIn,
          whatsappLeadId: params.get('leadId') || undefined,
        }),
      });
      navigate(`/folio/${res.booking.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitBooking(false);
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <CalendarPlus className="w-5 h-5 text-emerald-600" />
          Book Room (Single, Multi-Room & Multi-Day)
        </h1>
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-500 font-medium">Quick Stay:</span>
          {[1, 2, 3, 5, 7].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => applyGlobalDates(checkInDate, addDays(checkInDate, n))}
              className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 font-semibold text-slate-800 cursor-pointer"
            >
              +{n}D
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Room Selection */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
            1. Selected Rooms ({selectedRoomIds.length})
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
            {(roomsData?.rooms ?? []).map((r) => {
              const active = selectedRoomIds.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => toggleRoom(r.id)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                    active
                      ? 'bg-emerald-600 border-emerald-700 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {r.roomNumber} ({r.roomType})
                </button>
              );
            })}
          </div>
        </div>

        {/* Booked By + Customer Lookup */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              2. Booked By & Guest Details
            </div>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search existing customer..."
                className="w-full pl-8 pr-2 py-1 text-xs border border-slate-300 rounded-lg"
              />
              {custData && custData.customers.length > 0 && customerSearch.length >= 2 && (
                <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {custData.customers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => applyCustomer(c)}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-amber-50 border-b border-slate-100"
                    >
                      <div className="font-semibold">{c.fullName}</div>
                      <div className="text-[10px] text-slate-500">{c.mobileNumber}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              >
                {BOOKING_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Booking Person Full Name *
              </label>
              <input
                type="text"
                required
                value={bookedByName}
                onChange={(e) => setBookedByName(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Booking Person Mobile No
              </label>
              <input
                type="text"
                value={bookedByMobile}
                onChange={(e) => setBookedByMobile(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={bookedByEmail}
                onChange={(e) => setBookedByEmail(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company</label>
              <input
                type="text"
                value={bookedByCompany}
                onChange={(e) => setBookedByCompany(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Arrival Customer Name
              </label>
              <input
                type="text"
                value={arrivalCustomerName}
                onChange={(e) => setArrivalCustomerName(e.target.value)}
                placeholder="Same as Booked By if blank"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Arrival Customer Mobile
              </label>
              <input
                type="text"
                value={arrivalCustomerMobile}
                onChange={(e) => setArrivalCustomerMobile(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Instructions</label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Inclusions / Remarks (Printout)
              </label>
              <input
                type="text"
                value={printoutRemarks}
                onChange={(e) => setPrintoutRemarks(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Dates, Per-Room Booking Detail Table & Advance Payment */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="bg-emerald-600 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
            <span>3. Booking Detail — Stay Dates, Room Rates &amp; Advance Payment</span>
            <span className="bg-white/95 text-rose-600 px-2.5 py-0.5 rounded-full text-[11px] font-black">
              Booking Date - {formatDateDDMMMYYYY(todayStr())}
            </span>
          </div>

          <div className="p-4 space-y-3">
            {/* Global Dates / Nights Bar (updates all rows uniformly if adjusted) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Check-In Date</label>
                <BoldDatePicker
                  required
                  value={checkInDate}
                  onChange={(newIn) => applyGlobalDates(newIn, addDays(newIn, nights))}
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nights</label>
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => updateNights(nights - 1)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 font-bold text-slate-800 cursor-pointer"
                    aria-label="Decrease nights"
                  >
                    −
                  </button>
                  <span className="flex-1 text-center font-bold text-slate-900">
                    {nights} {nights === 1 ? 'Night' : 'Nights'}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateNights(nights + 1)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 font-bold text-slate-800 cursor-pointer"
                    aria-label="Increase nights"
                  >
                    +
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Check-Out Date</label>
                <BoldDatePicker
                  required
                  min={addDays(checkInDate, 1)}
                  value={checkOutDate}
                  onChange={(nextOut) => applyGlobalDates(checkInDate, nextOut)}
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Check-In Time</label>
                <input
                  type="text"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Check-Out Time</label>
                <input
                  type="text"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Meal Plan</label>
                <select
                  value={mealPlan}
                  onChange={(e) => setMealPlan(e.target.value as 'EP' | 'CP' | 'MAP' | 'AP')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                >
                  {MEAL_PLANS.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {usePerRoomDates && (
              <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                Custom per-room dates active from Room Booking Status — each room below keeps its
                own Check-In &amp; Check-Out date (you can edit any row individually, or use the
                top dates/nights bar to reset all rooms to the same dates).
              </div>
            )}

            {/* Old-Software Style Booking Detail Table with Per-Room Dates & Discounted Rate */}
            {roomRowsWithMeta.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-emerald-50 text-emerald-950 font-extrabold">
                    <tr>
                      <th className="p-2.5 text-left">Room No</th>
                      <th className="p-2.5 text-left">Check In Date</th>
                      <th className="p-2.5 text-left">Check Out Date</th>
                      <th className="p-2.5 text-right">Actual Rate</th>
                      <th className="p-2.5 text-right">Rate (Discounted)</th>
                      <th className="p-2.5 text-right">Row Total</th>
                      <th className="p-2.5 text-center w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {roomRowsWithMeta.map((row) => (
                      <tr key={row.rowKey} className="border-t border-slate-200 hover:bg-slate-50">
                        <td className="p-2 font-bold text-slate-900">
                          {row.room.roomNumber}{' '}
                          <span className="font-semibold text-slate-500">
                            ({row.room.categoryName})
                          </span>
                        </td>
                        <td className="p-2 min-w-[140px]">
                          <BoldDatePicker
                            value={row.checkInDate}
                            onChange={(val) => updateRowDate(row.idx, 'checkInDate', val)}
                          />
                        </td>
                        <td className="p-2 min-w-[140px]">
                          <BoldDatePicker
                            min={addDays(row.checkInDate, 1)}
                            value={row.checkOutDate}
                            onChange={(val) => updateRowDate(row.idx, 'checkOutDate', val)}
                          />
                        </td>
                        <td className="p-2 text-right font-semibold text-slate-600">
                          ₹{row.room.baseRate.toFixed(1)}
                        </td>
                        <td className="p-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={row.rate}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setRateOverrides((prev) => ({
                                ...prev,
                                [row.rowKey]: v,
                                [row.roomId]: v,
                              }));
                            }}
                            className="w-28 px-2 py-1 text-right border border-slate-300 rounded font-semibold"
                          />
                        </td>
                        <td className="p-2 text-right font-bold text-emerald-700 whitespace-nowrap">
                          ₹{row.rowTotal.toFixed(2)}{' '}
                          <span className="text-[10px] text-slate-400">({row.rowNights}N)</span>
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(row.idx)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                            title="Remove room row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Payment Row matching old software */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Advance Payment (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Transaction Type</label>
                <select
                  value={paymentTxnType}
                  onChange={(e) => setPaymentTxnType(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePreviousBalance}
                    onChange={(e) => setUsePreviousBalance(e.target.checked)}
                    disabled={!prevCustFound || prevBalance === 0}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  Use Previous Balance
                </label>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={directCheckIn}
                    onChange={(e) => setDirectCheckIn(e.target.checked)}
                    className="w-4 h-4 accent-blue-600"
                  />
                  Direct Check-In Immediately
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span>
              Rooms: <strong>{selectedRoomIds.length}</strong>
            </span>
            <span>
              Room-Nights: <strong>{totalRoomNights}</strong>
            </span>
            <span>
              Stay Total: <strong className="text-slate-900">₹{stayTotalAmount.toFixed(2)}</strong>
            </span>
            <span>
              Advance: <strong className="text-emerald-700">₹{advanceAmount.toFixed(2)}</strong>
            </span>
            <span>
              Prev. Balance:{' '}
              <strong
                className={
                  prevBalance > 0
                    ? 'text-emerald-700'
                    : prevBalance < 0
                      ? 'text-rose-600'
                      : 'text-slate-600'
                }
              >
                {prevBalLoading ? '...' : formatBalanceLabel(prevBalance)}
              </strong>
            </span>
            <span>
              Balance Due:{' '}
              <strong className="text-rose-600">
                ₹
                {Math.max(
                  0,
                  stayTotalAmount -
                    advanceAmount -
                    (usePreviousBalance ? prevBalance : 0),
                ).toFixed(2)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/home')}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                if (!bookedByName.trim()) {
                  setError('Booking Person Full Name is required.');
                  return;
                }
                void submitBooking(true);
              }}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Book & Check-In Now'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Saving Booking...' : 'Submit Booking'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
