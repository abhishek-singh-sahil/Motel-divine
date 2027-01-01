import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeftRight,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { BoldDatePicker } from '../components/BoldDatePicker';
import ShiftInterchangeModal from '../components/ShiftInterchangeModal';
import { formatDateDDMMMYYYY } from '../utils/dates';

interface TapeDayCell {
  date: string;
  status: 'AVAILABLE' | 'BOOKED' | 'CHECKED_IN' | 'DIRTY';
  bookingId: string | null;
  guestName: string | null;
  guestMobile?: string | null;
  bookedByName?: string | null;
  bookedByMobile?: string | null;
  source: string | null;
  checkInDate?: string | null;
  checkInTime?: string | null;
  checkOutDate?: string | null;
  rateCharged?: number | null;
  bookingCreatedAt?: string | null;
}

interface TapeRoomRow {
  id: string;
  roomNumber: string;
  floorNo: number;
  roomType: string;
  baseRate: number;
  days: TapeDayCell[];
}

interface TapeChartResponse {
  startDate: string;
  dates: string[];
  rooms: TapeRoomRow[];
}

function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatCreatedAt(iso?: string | null) {
  if (!iso) return 'NA';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'NA';
  const datePart = formatDateDDMMMYYYY(dt.toISOString().slice(0, 10));
  const timePart = dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} at ${timePart}`;
}

export default function BookingStatusPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [startDate, setStartDate] = useState(todayStr);
  const [daysCount, setDaysCount] = useState(4);
  // Selection key: `${roomId}__${date}` so staff can select any available room on any shown date
  const [selectedCells, setSelectedCells] = useState<string[]>([]);
  const [statusModalDate, setStatusModalDate] = useState<string | null>(null);
  const [selectionWarning, setSelectionWarning] = useState(false);
  const [shiftModalTarget, setShiftModalTarget] = useState<{ bookingId: string; roomId: string } | null>(null);
  const [waitingBusyId, setWaitingBusyId] = useState<string | null>(null);

  const handleSendToWaiting = async (bookingId: string) => {
    setWaitingBusyId(bookingId);
    try {
      await apiFetch(`/api/bookings/${bookingId}/send-to-waiting`, { method: 'POST' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['tape-chart'] }),
        queryClient.invalidateQueries({ queryKey: ['waiting-area'] }),
        queryClient.invalidateQueries({ queryKey: ['header-counts'] }),
      ]);
      setStatusModalDate(null);
      navigate('/home');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to move to Waiting Area');
    } finally {
      setWaitingBusyId(null);
    }
  };

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tape-chart', startDate, daysCount],
    queryFn: () =>
      apiFetch<TapeChartResponse>(
        `/api/dashboard/tape-chart?startDate=${startDate}&days=${daysCount}`,
      ),
  });

  useEffect(() => {
    if (!socket) return;
    const onRoomsUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: ['tape-chart'] });
    };
    socket.on('rooms:updated', onRoomsUpdated);
    socket.on('waiting-area:updated', onRoomsUpdated);
    return () => {
      socket.off('rooms:updated', onRoomsUpdated);
      socket.off('waiting-area:updated', onRoomsUpdated);
    };
  }, [socket, queryClient]);

  const toggleCell = (roomId: string, date: string) => {
    const key = `${roomId}__${date}`;
    setSelectedCells((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const selectedRoomIds = useMemo(
    () => Array.from(new Set(selectedCells.map((k) => k.split('__')[0]))),
    [selectedCells],
  );

  const selectedDates = useMemo(
    () => Array.from(new Set(selectedCells.map((k) => k.split('__')[1]))).sort(),
    [selectedCells],
  );

  const handleBookRoom = () => {
    if (selectedCells.length === 0) {
      setSelectionWarning(true);
      return;
    }
    const checkIn = selectedDates[0] || startDate;
    const lastDate = selectedDates[selectedDates.length - 1] || checkIn;
    const checkOut = addDays(lastDate, 1);
    const slotsParam = selectedCells.map((k) => k.replace('__', ':')).join(',');
    navigate(
      `/book-room?rooms=${selectedRoomIds.join(',')}&date=${checkIn}&checkOut=${checkOut}&slots=${encodeURIComponent(slotsParam)}`,
    );
  };

  const dates = data?.dates ?? [];
  const rooms = data?.rooms ?? [];

  // Build rows for the "Show Booking Status" popup for the selected date
  const statusRowsForModal = useMemo(() => {
    if (!statusModalDate) return [];
    const list: {
      roomId: string;
      roomNumber: string;
      roomType: string;
      cell: TapeDayCell;
    }[] = [];
    for (const r of rooms) {
      const cell = r.days.find((d) => d.date === statusModalDate);
      if (cell && (cell.status === 'CHECKED_IN' || cell.status === 'BOOKED')) {
        list.push({ roomId: r.id, roomNumber: r.roomNumber, roomType: r.roomType, cell });
      }
    }
    return list;
  }, [statusModalDate, rooms]);

  return (
    <div className="space-y-3">
      {/* Compact Toolbar — no redundant page heading */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setStartDate((d) => addDays(d, -daysCount));
              setSelectedCells([]);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev {daysCount} Days
          </button>
          <BoldDatePicker
            value={startDate}
            onChange={(next) => {
              setStartDate(next);
              setSelectedCells([]);
            }}
          />
          <button
            type="button"
            onClick={() => {
              setStartDate((d) => addDays(d, daysCount));
              setSelectedCells([]);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
          >
            Next {daysCount} Days
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setStartDate(todayStr());
              setSelectedCells([]);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
          >
            Today
          </button>
          <select
            value={daysCount}
            onChange={(e) => {
              setDaysCount(Number(e.target.value));
              setSelectedCells([]);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
          >
            <option value={4}>4 Days</option>
            <option value={7}>7 Days</option>
          </select>
          <button
            type="button"
            onClick={() => void refetch()}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCells.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedCells([])}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
            >
              Clear ({selectedCells.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleBookRoom}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0d3b32] hover:bg-[#145346] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
          >
            <BedDouble className="w-4 h-4" />
            Book Room ({selectedRoomIds.length})
          </button>
        </div>
      </div>

      {/* Multi-Day Room Button Grids (same button UI as Dashboard, 2-col grid per date) */}
      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading room booking status...
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            daysCount === 4
              ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
          }`}
        >
          {dates.map((dateStr) => {
            const availCount = rooms.filter(
              (r) => r.days.find((d) => d.date === dateStr)?.status === 'AVAILABLE',
            ).length;
            const bookedCount = rooms.filter(
              (r) => r.days.find((d) => d.date === dateStr)?.status === 'BOOKED',
            ).length;
            const inCount = rooms.filter(
              (r) => r.days.find((d) => d.date === dateStr)?.status === 'CHECKED_IN',
            ).length;

            return (
              <div
                key={dateStr}
                className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col"
              >
                {/* Date Header */}
                <div className="bg-[#162968] text-white px-3 py-2 flex items-center justify-between gap-2">
                  <div className="text-sm font-extrabold tracking-wide">
                    {formatDateDDMMMYYYY(dateStr)}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-100">
                      A:{availCount}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/30 text-amber-100">
                      B:{bookedCount}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/35 text-rose-100">
                      In:{inCount}
                    </span>
                  </div>
                </div>

                {/* 2-Column Room Button Grid matching Dashboard UI */}
                <div className="p-2.5 grid grid-cols-2 gap-1.5 flex-1 content-start">
                  {rooms.map((room) => {
                    const cell = room.days.find((d) => d.date === dateStr);
                    const status = cell?.status ?? 'AVAILABLE';
                    const isAvailable = status === 'AVAILABLE';
                    const isBooked = status === 'BOOKED';
                    const isCheckedIn = status === 'CHECKED_IN';
                    const isDirty = status === 'DIRTY';
                    // Dirty rooms remain fully selectable & bookable (only a visual cleaning reminder)
                    const isSelectable = isAvailable || isDirty;
                    const cellKey = `${room.id}__${dateStr}`;
                    const isSelected = selectedCells.includes(cellKey);

                    const pillStyle = isAvailable
                      ? 'bg-gradient-to-b from-[#66a816] to-[#4b8509] border-[#3d6c07] text-white hover:brightness-105'
                      : isDirty
                        ? 'bg-gradient-to-b from-[#9333ea] to-[#7e22ce] border-[#581c87] text-white hover:brightness-105'
                        : isCheckedIn
                          ? 'bg-gradient-to-b from-[#f472b6] to-[#ec4899] border-[#db2777] text-white hover:brightness-105'
                          : 'bg-gradient-to-b from-[#fbbf24] to-[#d97706] border-[#b45309] text-white hover:brightness-105';

                    return (
                      <div key={cellKey} className="flex items-center gap-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSelectable) {
                              toggleCell(room.id, dateStr);
                            } else if (cell?.bookingId) {
                              navigate(`/folio/${cell.bookingId}`);
                            }
                          }}
                          title={
                            isAvailable
                              ? `Room ${room.roomNumber} (${room.roomType}) — Available on ${formatDateDDMMMYYYY(dateStr)} (click to select)`
                              : isDirty
                                ? `Room ${room.roomNumber} (${room.roomType}) — Available (Needs Cleaning) on ${formatDateDDMMMYYYY(dateStr)} (click to select)`
                                : `${room.roomNumber}: ${cell?.guestName || status} (click to open folio)`
                          }
                          className={`flex-1 min-w-0 h-8 px-1.5 rounded-md border font-bold text-xs shadow-2xs flex items-center justify-center gap-1 transition cursor-pointer ${pillStyle} ${
                            isSelected ? 'ring-2 ring-[#0d3b32] ring-offset-1 scale-[0.98]' : ''
                          }`}
                        >
                          <span className="truncate leading-none">{room.roomNumber}</span>
                          {room.roomType && (
                            <span className="text-[9px] font-semibold opacity-90 leading-none">
                              {room.roomType}
                            </span>
                          )}
                          {isDirty && (
                            <span className="text-[8px] font-extrabold opacity-95 leading-none">
                              •
                            </span>
                          )}
                        </button>
                        <input
                          type="checkbox"
                          disabled={!isSelectable}
                          checked={isSelected}
                          onChange={() => isSelectable && toggleCell(room.id, dateStr)}
                          title={
                            isAvailable
                              ? `Select Room ${room.roomNumber} for ${formatDateDDMMMYYYY(dateStr)}`
                              : isDirty
                                ? `Select Room ${room.roomNumber} (Available · Needs Cleaning)`
                                : 'Room not available'
                          }
                          className="w-3.5 h-3.5 shrink-0 accent-[#0d3b32] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Show Booking Status Button at bottom of each day column */}
                <button
                  type="button"
                  onClick={() => setStatusModalDate(dateStr)}
                  className="w-full py-2 px-3 bg-slate-50 hover:bg-blue-50 border-t border-slate-200 text-blue-700 hover:text-blue-900 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  Show Booking Status
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Square Warning Popup when clicking Book Room without selecting any room */}
      {selectionWarning && (
        <div
          onClick={() => setSelectionWarning(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-[#7c2d12] rounded-xl w-80 aspect-square p-6 flex flex-col items-center justify-center text-center gap-4 shadow-2xl"
          >
            <div className="w-14 h-14 rounded-xl bg-amber-100 text-[#7c2d12] flex items-center justify-center">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-black text-slate-900">No Room Selected</h3>
              <p className="text-sm font-semibold text-slate-600 leading-relaxed">
                Please tick at least one available room checkbox first, then click{' '}
                <strong>Book Room</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectionWarning(false)}
              className="w-full py-2.5 rounded-lg bg-[#7c2d12] hover:bg-[#5c1d0c] text-white text-sm font-bold cursor-pointer"
            >
              OK, Got It
            </button>
          </div>
        </div>
      )}

      {/* Show Booking Status Popup Modal */}
      {statusModalDate && (
        <div
          onClick={() => setStatusModalDate(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-300 shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
          >
            {/* Big Bold Date Header */}
            <div className="px-5 py-3.5 bg-[#162968] text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                  Booking Status Details
                </div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                  {formatDateDDMMMYYYY(statusModalDate)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStatusModalDate(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7c2d12] hover:bg-[#5c1d0c] text-white text-sm font-extrabold shadow-sm cursor-pointer"
              >
                <span>Close</span>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary Strip */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-3 text-xs font-bold shrink-0">
              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
                Checked In: {statusRowsForModal.filter((r) => r.cell.status === 'CHECKED_IN').length}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                Booked: {statusRowsForModal.filter((r) => r.cell.status === 'BOOKED').length}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900">
                Available: {Math.max(0, rooms.length - statusRowsForModal.length)}
              </span>
            </div>

            {/* Detailed Booking Table */}
            <div className="overflow-y-auto flex-1 p-4">
              {statusRowsForModal.length === 0 ? (
                <div className="py-12 text-center text-sm font-semibold text-slate-500">
                  All rooms are available on {formatDateDDMMMYYYY(statusModalDate)}.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {statusRowsForModal.map(({ roomId, roomNumber, roomType, cell }) => {
                    const isCheckedIn = cell.status === 'CHECKED_IN';
                    const isDirect = !cell.bookedByName || cell.bookedByName === cell.guestName;
                    return (
                      <div
                        key={`${roomNumber}-${cell.bookingId}`}
                        className="p-3.5 bg-white hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="shrink-0 text-center w-20">
                            <div
                              className={`rounded-lg py-1.5 px-2 font-black text-sm text-white ${
                                isCheckedIn ? 'bg-rose-600' : 'bg-amber-600'
                              }`}
                            >
                              {roomNumber}
                            </div>
                            <div className="text-[10px] font-bold text-slate-500 mt-0.5">
                              {roomType}
                            </div>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                  isCheckedIn
                                    ? 'bg-pink-100 text-pink-800'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {isCheckedIn ? 'Checked In' : 'Booked'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                                {isDirect ? 'Direct Check In' : `Booked By: ${cell.bookedByName}`}
                              </span>
                              {cell.source && (
                                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[10px] font-bold">
                                  {cell.source}
                                </span>
                              )}
                            </div>

                            <div className="text-sm font-extrabold text-slate-900">
                              {cell.guestName || 'Guest'}{' '}
                              {(cell.guestMobile || cell.bookedByMobile) && (
                                <span className="font-mono text-xs font-semibold text-slate-600">
                                  ({cell.guestMobile || cell.bookedByMobile})
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                              <span>
                                <strong>Check In:</strong>{' '}
                                {cell.checkInDate ? formatDateDDMMMYYYY(cell.checkInDate) : '--'}{' '}
                                {cell.checkInTime ? `at ${cell.checkInTime}` : ''}
                              </span>
                              <span>
                                <strong>Check Out:</strong>{' '}
                                {cell.checkOutDate ? formatDateDDMMMYYYY(cell.checkOutDate) : '--'}
                              </span>
                              <span>
                                <strong>Rate:</strong>{' '}
                                <span className="font-bold text-emerald-700">
                                  ₹{Number(cell.rateCharged || 0).toFixed(1)}
                                </span>
                              </span>
                              <span>
                                <strong>Booking Date:</strong> {formatCreatedAt(cell.bookingCreatedAt)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {cell.bookingId && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setShiftModalTarget({ bookingId: cell.bookingId!, roomId })
                              }
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" /> Shift / Interchange
                            </button>
                            <button
                              type="button"
                              disabled={waitingBusyId === cell.bookingId}
                              onClick={() => void handleSendToWaiting(cell.bookingId!)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              {waitingBusyId === cell.bookingId ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Clock className="w-3.5 h-3.5" />
                              )}
                              Waiting Area
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setStatusModalDate(null);
                                navigate(`/folio/${cell.bookingId}`);
                              }}
                              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#162968] hover:bg-[#1e3a8a] text-white text-xs font-bold cursor-pointer"
                            >
                              Open Folio <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ShiftInterchangeModal
        bookingId={shiftModalTarget?.bookingId ?? null}
        initialFromRoomId={shiftModalTarget?.roomId}
        onClose={() => setShiftModalTarget(null)}
        onSuccess={() => void refetch()}
      />
    </div>
  );
}
