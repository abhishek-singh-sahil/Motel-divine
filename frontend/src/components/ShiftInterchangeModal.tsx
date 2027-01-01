import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  LogIn,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { formatDateDDMMMYYYY } from '../utils/dates';

interface SourceRoomItem {
  roomId: string;
  roomNumber: string;
  roomType: string;
  categoryName: string;
  baseRate: number;
  stayDates: string[];
  currentRatePerNight: number;
}

interface AvailableRoomOption {
  id: string;
  roomNumber: string;
  floorNo: number;
  roomType: string;
  categoryName: string;
  baseRate: number;
  housekeepingStatus: string;
  sameCategory: boolean;
}

interface BookedInterchangeOption {
  id: string;
  roomNumber: string;
  floorNo: number;
  roomType: string;
  categoryName: string;
  baseRate: number;
  housekeepingStatus: string;
  sameCategory: boolean;
  otherBookingId: string;
  otherArrivalCode: string;
  otherGuestName: string;
  otherGuestMobile: string;
  otherSource: string;
  otherCheckInDate: string;
  otherCheckOutDate: string;
  otherNights: number;
  otherRatePerNight: number;
  otherTotalRoomAmount: number;
  otherPaidAmount: number;
}

interface ShiftOptionsResponse {
  booking: {
    id: string;
    arrivalCode: string;
    source: string;
    status: string;
    guestName: string;
    guestMobile: string;
    checkInDate: string;
    checkOutDate: string;
    totalRoomAmount: number;
    paidAmount: number;
    inWaitingArea: boolean;
    waitingPrevRoomLabel: string;
    waitingPrevRoomCategory: string;
    portalCode: string | null;
    voucherNumber: number | null;
  };
  isFromWaitingArea: boolean;
  sourceRooms: SourceRoomItem[];
  activeFromRoomId: string | null;
  targetStayDates: string[];
  nightsCount: number;
  currentRatePerNight: number;
  availableRooms: AvailableRoomOption[];
  bookedRoomsForInterchange: BookedInterchangeOption[];
}

export interface ShiftInterchangeModalProps {
  bookingId: string | null;
  initialFromRoomId?: string;
  onClose: () => void;
  onSuccess?: (message?: string) => void;
  showWaitingAreaButton?: boolean;
  navigateDashboardOnWaiting?: boolean;
}

type SelectedTarget =
  | { kind: 'AVAILABLE'; room: AvailableRoomOption }
  | { kind: 'INTERCHANGE'; room: BookedInterchangeOption }
  | null;

export default function ShiftInterchangeModal({
  bookingId,
  initialFromRoomId = '',
  onClose,
  onSuccess,
  showWaitingAreaButton = true,
  navigateDashboardOnWaiting = true,
}: ShiftInterchangeModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOutsideRef = useRef(false);

  const [fromRoomId, setFromRoomId] = useState(initialFromRoomId);
  const [search, setSearch] = useState('');
  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget>(null);
  const [rateInput, setRateInput] = useState('');
  const [swapRateInput, setSwapRateInput] = useState('');
  const [busyAction, setBusyAction] = useState<'SHIFT' | 'WAITING' | 'CANCEL' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setFromRoomId(initialFromRoomId);
    setSelectedTarget(null);
    setSearch('');
    setErrorMsg('');
    setRateInput('');
    setSwapRateInput('');
  }, [bookingId, initialFromRoomId]);

  // Open/close native <dialog> via showModal() so browser manages focus, top-layer & Esc
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (bookingId) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [bookingId]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['shift-options', bookingId, fromRoomId],
    queryFn: () =>
      apiFetch<ShiftOptionsResponse>(
        `/api/bookings/${bookingId}/shift-options${
          fromRoomId ? `?fromRoomId=${encodeURIComponent(fromRoomId)}` : ''
        }`,
      ),
    enabled: Boolean(bookingId),
    staleTime: 0,
  });

  useEffect(() => {
    if (data && rateInput === '') {
      setRateInput(String(data.currentRatePerNight));
    }
  }, [data, rateInput]);

  useEffect(() => {
    if (data?.activeFromRoomId && !fromRoomId && !data.isFromWaitingArea) {
      setFromRoomId(data.activeFromRoomId);
    }
  }, [data, fromRoomId]);

  const invalidateAll = async (extraBookingId?: string) => {
    const keys = [
      ['dashboard'],
      ['tape-chart'],
      ['datewise-status'],
      ['bookings-list'],
      ['booked-for-checkin'],
      ['waiting-area'],
      ['header-counts'],
      ['folio', bookingId],
    ];
    if (extraBookingId) keys.push(['folio', extraBookingId]);
    await Promise.all(keys.map((k) => queryClient.invalidateQueries({ queryKey: k })));
  };

  const filteredAvailable = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data?.availableRooms ?? [];
    if (!q) return list;
    return list.filter(
      (r) =>
        r.roomNumber.toLowerCase().includes(q) ||
        r.roomType.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q),
    );
  }, [data?.availableRooms, search]);

  const filteredBooked = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data?.bookedRoomsForInterchange ?? [];
    if (!q) return list;
    return list.filter(
      (r) =>
        r.roomNumber.toLowerCase().includes(q) ||
        r.roomType.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q) ||
        r.otherGuestName.toLowerCase().includes(q),
    );
  }, [data?.bookedRoomsForInterchange, search]);

  const activeSourceRoom = useMemo(
    () => (data?.sourceRooms ?? []).find((r) => r.roomId === fromRoomId) ?? data?.sourceRooms[0] ?? null,
    [data?.sourceRooms, fromRoomId],
  );

  // Instant browser-side balance preview
  const liveCalc = useMemo(() => {
    if (!data) return null;
    const nights = Math.max(1, data.nightsCount || 1);
    const oldRate = data.currentRatePerNight;
    const parsedRate = Number(rateInput);
    const nextRate = Number.isFinite(parsedRate) && parsedRate >= 0 ? parsedRate : oldRate;
    const oldRoomPortion = data.isFromWaitingArea ? data.booking.totalRoomAmount : oldRate * nights;
    const otherRoomsTotal = Math.max(0, data.booking.totalRoomAmount - oldRoomPortion);
    const newTotal = Math.round((otherRoomsTotal + nextRate * nights) * 100) / 100;
    const diff = Math.round((newTotal - data.booking.totalRoomAmount) * 100) / 100;
    const balance = Math.round((newTotal - data.booking.paidAmount) * 100) / 100;
    return { nights, nextRate, newTotal, diff, balance };
  }, [data, rateInput]);

  const handleSelectAvailable = (room: AvailableRoomOption) => {
    setSelectedTarget({ kind: 'AVAILABLE', room });
    setErrorMsg('');
    if (!rateInput) setRateInput(String(data?.currentRatePerNight ?? room.baseRate));
  };

  const handleSelectInterchange = (room: BookedInterchangeOption) => {
    setSelectedTarget({ kind: 'INTERCHANGE', room });
    setErrorMsg('');
    if (!rateInput) setRateInput(String(data?.currentRatePerNight ?? room.baseRate));
    setSwapRateInput(String(room.otherRatePerNight));
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingId || !data || !selectedTarget) {
      setErrorMsg('Select a room first.');
      return;
    }
    const parsedRate = Number(rateInput);
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      setErrorMsg('Enter a valid room rent.');
      return;
    }

    setBusyAction('SHIFT');
    setErrorMsg('');
    try {
      if (selectedTarget.kind === 'INTERCHANGE') {
        const parsedSwap = Number(swapRateInput);
        const res = await apiFetch<{ message?: string }>(`/api/bookings/${bookingId}/shift-room`, {
          method: 'POST',
          body: JSON.stringify({
            mode: 'INTERCHANGE',
            fromRoomId: activeSourceRoom?.roomId,
            toRoomId: selectedTarget.room.id,
            swapBookingId: selectedTarget.room.otherBookingId,
            newRatePerNight: parsedRate,
            swapNewRatePerNight: Number.isFinite(parsedSwap) && parsedSwap >= 0 ? parsedSwap : undefined,
          }),
        });
        await invalidateAll(selectedTarget.room.otherBookingId);
        onSuccess?.(res.message || 'Rooms interchanged.');
        onClose();
      } else {
        const res = await apiFetch<{ message?: string }>(`/api/bookings/${bookingId}/shift-room`, {
          method: 'POST',
          body: JSON.stringify({
            mode: 'SHIFT',
            fromRoomId: data.isFromWaitingArea ? undefined : activeSourceRoom?.roomId,
            toRoomId: selectedTarget.room.id,
            newRatePerNight: parsedRate,
          }),
        });
        await invalidateAll();
        onSuccess?.(res.message || `Shifted to Room ${selectedTarget.room.roomNumber}.`);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Room shift failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendToWaiting = async () => {
    if (!bookingId || !data) return;
    setBusyAction('WAITING');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ message?: string }>(
        `/api/bookings/${bookingId}/send-to-waiting`,
        { method: 'POST' },
      );
      await invalidateAll();
      onSuccess?.(res.message || 'Moved to Waiting Area.');
      onClose();
      if (navigateDashboardOnWaiting) navigate('/home');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to move to Waiting Area.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelBooking = async () => {
    if (!bookingId) return;
    if (!window.confirm('Cancel this booking?')) return;
    setBusyAction('CANCEL');
    setErrorMsg('');
    try {
      await apiFetch(`/api/bookings/${bookingId}/cancel`, { method: 'POST' });
      await invalidateAll();
      onSuccess?.('Booking cancelled.');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cancel failed.');
    } finally {
      setBusyAction(null);
    }
  };

  // Fallback light-dismiss for Safari (where closedby="any" isn't supported yet)
  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const voucherPath =
    data?.booking.portalCode && data?.booking.voucherNumber
      ? `/guest/${data.booking.portalCode}/bv${data.booking.voucherNumber}`
      : null;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="shift-interchange-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pointerDownOutsideRef.current = isOutsideDialog(e);
      }}
      onPointerUp={(e) => {
        if (pointerDownOutsideRef.current && isOutsideDialog(e)) onClose();
        pointerDownOutsideRef.current = false;
      }}
      className="app-dialog rounded-2xl shadow-2xl"
    >
      <div className="bg-white rounded-2xl border border-slate-300 overflow-hidden flex flex-col max-h-[90dvh] text-slate-900">
        {/* Header */}
        <div className="px-4 py-3 bg-[#34251e] text-[#f7f3ec] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h1 id="shift-interchange-title" className="text-base font-extrabold flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">
                {data?.isFromWaitingArea
                  ? `Waiting Area · Prev ${data.booking.waitingPrevRoomLabel || 'NA'}`
                  : `Shift / Interchange Room ${activeSourceRoom?.roomNumber || ''}`}
              </span>
            </h1>
            {data && (
              <div className="text-[11px] text-[#e8dcc8] mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <strong className="text-white">{data.booking.guestName}</strong>
                <span>
                  {formatDateDDMMMYYYY(data.booking.checkInDate)} →{' '}
                  {formatDateDDMMMYYYY(data.booking.checkOutDate)} ({data.nightsCount}N)
                </span>
                <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                  {data.booking.status}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5c3d28] hover:bg-[#49352a] text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Close
          </button>
        </div>

        {/* Body */}
        {isLoading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading rooms...
          </div>
        ) : isError ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700">
              {error instanceof Error ? error.message : 'Failed to load rooms.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : data ? (
          <form onSubmit={handleConfirmSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="p-4 overflow-y-auto flex-1 space-y-3.5 text-xs">
              {errorMsg && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                  {errorMsg}
                </div>
              )}

              {/* Multi-room source selector */}
              {!data.isFromWaitingArea && data.sourceRooms.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-600 mr-1">From:</span>
                  {data.sourceRooms.map((sr) => (
                    <button
                      key={sr.roomId}
                      type="button"
                      onClick={() => {
                        setFromRoomId(sr.roomId);
                        setSelectedTarget(null);
                        setRateInput(String(sr.currentRatePerNight));
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                        activeSourceRoom?.roomId === sr.roomId
                          ? 'bg-[#34251e] text-white border-[#34251e]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Room {sr.roomNumber} ({sr.roomType})
                    </button>
                  ))}
                </div>
              )}

              {/* Search + Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search room #, type, guest..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    autoFocus
                  />
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" /> Available ({filteredAvailable.length})
                  </span>
                  {!data.isFromWaitingArea && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-yellow-100 text-amber-950 border border-yellow-400">
                      <span className="w-2 h-2 rounded-full bg-amber-500" /> Booked — Swap ({filteredBooked.length})
                    </span>
                  )}
                </div>
              </div>

              {/* Available Rooms Grid */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                  Available Rooms (Shift)
                </div>
                {filteredAvailable.length === 0 ? (
                  <div className="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-center text-slate-500">
                    No available rooms on these dates.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
                    {filteredAvailable.map((room) => {
                      const active =
                        selectedTarget?.kind === 'AVAILABLE' && selectedTarget.room.id === room.id;
                      const isDirty = room.housekeepingStatus === 'DIRTY';
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => handleSelectAvailable(room)}
                          className={`p-2 rounded-lg border-2 text-center cursor-pointer transition-all ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-900 ring-2 ring-emerald-400 shadow-sm'
                              : isDirty
                                ? 'bg-purple-50 text-purple-950 border-purple-300 hover:bg-purple-100'
                                : 'bg-emerald-50/75 text-emerald-950 border-emerald-300 hover:bg-emerald-100'
                          }`}
                        >
                          <div className="text-sm font-black leading-none">{room.roomNumber}</div>
                          <div className={`text-[10px] font-semibold mt-0.5 truncate ${active ? 'text-emerald-100' : 'opacity-75'}`}>
                            {room.roomType}
                          </div>
                          <div className={`text-[10px] font-bold mt-0.5 ${active ? 'text-white' : 'text-emerald-800'}`}>
                            ₹{room.baseRate}
                          </div>
                          {isDirty && !active && (
                            <span className="inline-block mt-0.5 px-1 rounded bg-purple-700 text-white text-[8px] font-bold">
                              DIRTY
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Booked Rooms (Yellow BG) for Interchange */}
              {!data.isFromWaitingArea && filteredBooked.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                    Booked Rooms (Interchange)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                    {filteredBooked.map((room) => {
                      const active =
                        selectedTarget?.kind === 'INTERCHANGE' && selectedTarget.room.id === room.id;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => handleSelectInterchange(room)}
                          className={`p-2 rounded-lg border-2 text-left cursor-pointer transition-all ${
                            active
                              ? 'bg-amber-500 text-white border-amber-900 ring-2 ring-yellow-300 shadow-sm'
                              : 'bg-yellow-100 text-amber-950 border-yellow-400 hover:bg-yellow-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-sm font-black">
                              {room.roomNumber}{' '}
                              <span className={`text-[10px] font-bold ${active ? 'text-amber-100' : 'text-amber-800'}`}>
                                {room.roomType}
                              </span>
                            </span>
                            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${active ? 'bg-black/20 text-white' : 'bg-yellow-200 text-amber-950'}`}>
                              ₹{room.otherRatePerNight}
                            </span>
                          </div>
                          <div className={`text-[11px] font-bold truncate mt-0.5 ${active ? 'text-white' : 'text-slate-900'}`}>
                            {room.otherGuestName}
                          </div>
                          <div className={`text-[10px] truncate ${active ? 'text-amber-100' : 'text-amber-800'}`}>
                            {formatDateDDMMMYYYY(room.otherCheckInDate)} →{' '}
                            {formatDateDDMMMYYYY(room.otherCheckOutDate)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Room Rent & Live Balance Calculation */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="shift-rate-input" className="font-bold text-slate-700">
                        Room Rent / Night (₹)
                      </label>
                      {selectedTarget && (
                        <button
                          type="button"
                          onClick={() => setRateInput(String(selectedTarget.room.baseRate))}
                          className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                        >
                          Use ₹{selectedTarget.room.baseRate}
                        </button>
                      )}
                    </div>
                    <input
                      id="shift-rate-input"
                      type="number"
                      min={0}
                      step="0.01"
                      value={rateInput}
                      onChange={(e) => setRateInput(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-extrabold text-slate-900 tabular-nums"
                    />
                  </div>

                  {selectedTarget?.kind === 'INTERCHANGE' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="swap-rate-input" className="font-bold text-amber-900 truncate">
                          Swap Guest ({selectedTarget.room.otherGuestName.split(' ')[0]}) Rent/N (₹)
                        </label>
                      </div>
                      <input
                        id="swap-rate-input"
                        type="number"
                        min={0}
                        step="0.01"
                        value={swapRateInput}
                        onChange={(e) => setSwapRateInput(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-yellow-400 bg-yellow-50 text-sm font-extrabold text-amber-950 tabular-nums"
                      />
                    </div>
                  )}
                </div>

                {liveCalc && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 text-center">
                    <div className="bg-white rounded-lg p-1.5 border border-slate-200">
                      <div className="text-[10px] font-semibold text-slate-500">Current Total</div>
                      <div className="text-xs font-extrabold tabular-nums">
                        ₹{data.booking.totalRoomAmount.toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-white rounded-lg p-1.5 border border-slate-200">
                      <div className="text-[10px] font-semibold text-slate-500">New Total</div>
                      <div className="text-xs font-extrabold text-slate-900 tabular-nums">
                        ₹{liveCalc.newTotal.toFixed(2)}
                        {Math.abs(liveCalc.diff) >= 0.01 && (
                          <span className={`ml-1 text-[10px] ${liveCalc.diff > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            ({liveCalc.diff > 0 ? '+' : ''}
                            {liveCalc.diff.toFixed(0)})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="bg-white rounded-lg p-1.5 border border-slate-200">
                      <div className="text-[10px] font-semibold text-slate-500">Paid</div>
                      <div className="text-xs font-extrabold text-emerald-700 tabular-nums">
                        ₹{data.booking.paidAmount.toFixed(2)}
                      </div>
                    </div>
                    <div
                      className={`rounded-lg p-1.5 border ${
                        liveCalc.balance < -0.01
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : liveCalc.balance > 0.01
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    >
                      <div className="text-[10px] font-semibold opacity-75">
                        {liveCalc.balance < -0.01 ? 'Extra Credit' : 'Balance Due'}
                      </div>
                      <div className="text-xs font-extrabold tabular-nums">
                        ₹{Math.abs(liveCalc.balance).toFixed(2)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Links Row (Voucher, Folio, Check-In, Cancel) */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/folio/${data.booking.id}`);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Folio
                </button>
                {voucherPath && (
                  <a
                    href={voucherPath}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700"
                  >
                    <FileText className="w-3.5 h-3.5" /> Booking Voucher
                  </a>
                )}
                {data.booking.status === 'BOOKED' && !data.isFromWaitingArea && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(`/check-in?bookingId=${data.booking.id}`);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 font-semibold text-blue-800 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" /> Check In
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleCancelBooking()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 font-semibold text-rose-700 ml-auto cursor-pointer"
                >
                  {busyAction === 'CANCEL' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  Cancel Booking
                </button>
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="px-4 py-3 bg-[#f7f3ec] border-t border-[#d4c0a5] flex flex-wrap items-center justify-end gap-2 shrink-0">
              {showWaitingAreaButton && !data.isFromWaitingArea && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSendToWaiting()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#5c3d28] bg-white hover:bg-[#e8dcc8] text-[#34251e] text-xs font-extrabold cursor-pointer"
                >
                  {busyAction === 'WAITING' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Clock className="w-4 h-4" />
                  )}
                  Send to Waiting Area
                </button>
              )}

              <button
                type="submit"
                disabled={busyAction !== null || !selectedTarget}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50 ${
                  selectedTarget?.kind === 'INTERCHANGE'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {busyAction === 'SHIFT' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowLeftRight className="w-4 h-4" />
                )}
                {selectedTarget?.kind === 'INTERCHANGE'
                  ? `Interchange ${activeSourceRoom?.roomNumber || ''} ⇄ ${selectedTarget.room.roomNumber}`
                  : selectedTarget?.kind === 'AVAILABLE'
                    ? `Shift to Room ${selectedTarget.room.roomNumber}`
                    : 'Select a Room'}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </dialog>
  );
}
