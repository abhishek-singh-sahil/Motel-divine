import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LogIn,
  PartyPopper,
  Plus,
  RefreshCw,
  Search,
  Utensils,
  X,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import { BoldDatePicker } from '../components/BoldDatePicker';
import { formatDateDDMMMYYYY } from '../utils/dates';
import type { DashboardHall, DashboardRoom } from '../types';

interface DashboardResponse {
  date: string;
  stats: {
    totalRooms: number;
    availableCount: number;
    bookedCount: number;
    occupiedCount: number;
    dirtyCount: number;
    newRoomQueries: number;
    newWhatsAppLeads: number;
  };
  rooms: DashboardRoom[];
  halls: DashboardHall[];
  externalOrders: {
    id: string;
    platform: string;
    externalOrderId: string;
    customerName: string;
    billValue: number;
    status: string;
  }[];
  tasks: { id: string; detail: string; status: string }[];
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export default function HomeDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>([]);
  const [selectedHallSlots, setSelectedHallSlots] = useState<
    { hallId: string; hallName: string; shift: 'FIRST' | 'SECOND' | 'THIRD'; rate: number }[]
  >([]);
  const [selectionError, setSelectionError] = useState<{
    title: string;
    message: string;
    kind: 'room' | 'hall';
  } | null>(null);
  const [confirmInhouseOpen, setConfirmInhouseOpen] = useState(false);
  const [inhouseBusy, setInhouseBusy] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'BOOKED' | 'CHECKED_IN' | 'DIRTY'>('ALL');
  const [hoveredRoom, setHoveredRoom] = useState<{
    room: DashboardRoom;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredHall, setHoveredHall] = useState<{
    hall: DashboardHall;
    shift: DashboardHall['shifts'][number];
    x: number;
    y: number;
  } | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    };
    socket.on('rooms:updated', refresh);
    socket.on('whatsapp:lead', refresh);
    socket.on('resavenue:booking', refresh);
    socket.on('room:query', refresh);
    socket.on('food:order', refresh);
    return () => {
      socket.off('rooms:updated', refresh);
      socket.off('whatsapp:lead', refresh);
      socket.off('resavenue:booking', refresh);
      socket.off('room:query', refresh);
      socket.off('food:order', refresh);
    };
  }, [socket, queryClient]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['dashboard', selectedDate],
    queryFn: () => apiFetch<DashboardResponse>(`/api/dashboard?date=${selectedDate}`),
  });

  const roomsByFloor = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    const map = new Map<number, DashboardRoom[]>();
    const isBookedQuery = q === 'bkd' || q === 'booked' || q === 'book';
    const isCheckedInQuery = q === 'in' || q === 'checked in' || q === 'checked-in' || q === 'occupied';
    const isDirtyQuery = q === 'dirty' || q === 'clean';
    const isAvailQuery = q === 'avail' || q === 'available' || q === 'vacant' || q === 'free';

    for (const r of data?.rooms ?? []) {
      if (statusFilter !== 'ALL' && r.availability !== statusFilter) {
        continue;
      }
      if (q) {
        const matchesStatus =
          (isBookedQuery && r.availability === 'BOOKED') ||
          (isCheckedInQuery && r.availability === 'CHECKED_IN') ||
          (isDirtyQuery && r.availability === 'DIRTY') ||
          (isAvailQuery && r.availability === 'AVAILABLE');

        const matchesText =
          r.roomNumber.toLowerCase().includes(q) ||
          r.roomType.toLowerCase().includes(q) ||
          (r.guestName || '').toLowerCase().includes(q) ||
          (r.bookedByName || '').toLowerCase().includes(q) ||
          (r.bookedByMobile || '').toLowerCase().includes(q) ||
          (r.arrivalCustomerMobile || '').toLowerCase().includes(q) ||
          (r.source || '').toLowerCase().includes(q) ||
          (r.arrivalCode || '').toLowerCase().includes(q);

        if (!matchesStatus && !matchesText) {
          continue;
        }
      }
      const list = map.get(r.floorNo) ?? [];
      list.push(r);
      map.set(r.floorNo, list);
    }
    return {
      floor1: map.get(1) ?? [],
      floor2: map.get(2) ?? [],
      floor3: map.get(3) ?? [],
      floor4: map.get(4) ?? [],
    };
  }, [data?.rooms, quickSearch, statusFilter]);

  const matchingRoomSuggestions = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) {
      return (data?.rooms ?? [])
        .filter((r) => r.availability === 'CHECKED_IN' || r.availability === 'BOOKED')
        .slice(0, 6);
    }
    return (data?.rooms ?? [])
      .filter(
        (r) =>
          r.roomNumber.toLowerCase().includes(q) ||
          r.roomType.toLowerCase().includes(q) ||
          (r.guestName || '').toLowerCase().includes(q) ||
          (r.bookedByName || '').toLowerCase().includes(q) ||
          (r.bookedByMobile || '').toLowerCase().includes(q) ||
          (r.arrivalCustomerMobile || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [data?.rooms, quickSearch]);

  const toggleRoom = (id: string) => {
    setSelectedRoomIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBookRoom = () => {
    if (selectedRoomIds.length === 0) {
      setSelectionError({
        kind: 'room',
        title: 'No Room Selected',
        message: 'Please tick at least one available room checkbox first, then click Book Room.',
      });
      return;
    }
    navigate(`/book-room?rooms=${selectedRoomIds.join(',')}&date=${selectedDate}`);
  };

  const handleCheckIn = () => {
    if (selectedRoomIds.length === 0) {
      navigate(`/check-in?date=${selectedDate}`);
      return;
    }
    navigate(`/check-in?rooms=${selectedRoomIds.join(',')}&date=${selectedDate}`);
  };

  const remainingAvailableRooms = useMemo(
    () =>
      (data?.rooms ?? []).filter(
        (r) => r.availability === 'AVAILABLE' || r.availability === 'DIRTY',
      ),
    [data?.rooms],
  );

  const handleBookInhouse = () => {
    if (remainingAvailableRooms.length === 0) {
      setSelectionError({
        kind: 'room',
        title: 'No Available Rooms',
        message: 'All rooms are already booked or checked in for this date.',
      });
      return;
    }
    setConfirmInhouseOpen(true);
  };

  const confirmBookAllInhouse = async () => {
    if (remainingAvailableRooms.length === 0) return;
    setInhouseBusy(true);
    try {
      await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomIds: remainingAvailableRooms.map((r) => r.id),
          source: 'SELF',
          bookedByName: 'Amitash inhouse',
          bookedByMobile: '1234567890',
          arrivalCustomerName: 'Amitash inhouse',
          arrivalCustomerMobile: '1234567890',
          checkInDate: selectedDate,
          checkOutDate: addDays(selectedDate, 1),
          isInhouse: true,
          directCheckIn: false,
          instructions: 'Inhouse Lock (ResAvenue / OTA Block)',
        }),
      });
      setSelectedRoomIds([]);
      setConfirmInhouseOpen(false);
      await refetch();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create Inhouse booking');
    } finally {
      setInhouseBusy(false);
    }
  };

  const toggleHallSlot = (
    hall: DashboardHall,
    shift: 'FIRST' | 'SECOND' | 'THIRD',
  ) => {
    setSelectedHallSlots((prev) => {
      const exists = prev.some((x) => x.hallId === hall.id && x.shift === shift);
      if (exists) {
        return prev.filter((x) => !(x.hallId === hall.id && x.shift === shift));
      }
      return [...prev, { hallId: hall.id, hallName: hall.name, shift, rate: hall.rate }];
    });
  };

  const handleBookHall = () => {
    if (selectedHallSlots.length === 0) {
      setSelectionError({
        kind: 'hall',
        title: 'No Hall Shift Selected',
        message: 'Please tick at least one available Banquet Hall shift (S1, S2, or S3) first, then click Book Hall.',
      });
      return;
    }
    navigate(
      `/halls?slots=${encodeURIComponent(JSON.stringify(selectedHallSlots))}&date=${selectedDate}`,
    );
  };

  const handleMarkHallClean = async (hallId: string, shift: 'FIRST' | 'SECOND' | 'THIRD') => {
    try {
      await apiFetch(`/api/halls/halls/${hallId}/mark-clean`, {
        method: 'POST',
        body: JSON.stringify({ shift }),
      });
      await refetch();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to mark hall shift clean');
    }
  };

  const handleMarkClean = async (roomId: string) => {
    try {
      await apiFetch(`/api/admin/rooms/${roomId}/mark-clean`, { method: 'POST' });
      await refetch();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to mark room clean');
    }
  };

  const renderRoomCard = (room: DashboardRoom) => {
    const isChecked = selectedRoomIds.includes(room.id);
    const isAvailable = room.availability === 'AVAILABLE';
    const isBooked = room.availability === 'BOOKED';
    const isDirty = room.availability === 'DIRTY';
    const borderClass = isAvailable
      ? 'bg-gradient-to-br from-emerald-100/85 via-teal-50/75 to-emerald-100/70 backdrop-blur-md border-emerald-400/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] hover:from-emerald-200/85 hover:to-teal-100/85 text-emerald-950'
      : isDirty
        ? 'bg-purple-200 border-purple-700 hover:bg-purple-300 text-purple-950'
        : isBooked
          ? 'bg-amber-200 border-amber-600 hover:bg-amber-300 text-amber-950'
          : 'bg-pink-200 border-pink-600 hover:bg-pink-300 text-pink-950';

    return (
      <div
        key={room.id}
        role="button"
        tabIndex={0}
        onClick={() => {
          if (room.bookingId) {
            navigate(`/folio/${room.bookingId}`);
          } else {
            toggleRoom(room.id);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (room.bookingId) navigate(`/folio/${room.bookingId}`);
            else toggleRoom(room.id);
          }
        }}
        onMouseEnter={(e) => {
          if (hoverTimerRef.current !== null) {
            window.clearTimeout(hoverTimerRef.current);
          }
          if (!isAvailable && !isDirty) {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = Math.min(rect.left, window.innerWidth - 340);
            const y = rect.bottom + 8 > window.innerHeight - 240 ? rect.top - 220 : rect.bottom + 8;
            hoverTimerRef.current = window.setTimeout(() => {
              setHoveredRoom({ room, x, y });
            }, 500);
          }
        }}
        onMouseLeave={() => {
          if (hoverTimerRef.current !== null) {
            window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
          }
          setHoveredRoom(null);
        }}
        className={`group relative room-card-btn rounded-lg border-2 px-2 py-2 select-none flex flex-col items-center justify-center text-center cursor-pointer overflow-hidden min-w-0 min-h-[58px] ${borderClass} ${
          isChecked ? 'ring-2 ring-blue-600 from-emerald-200/95 to-teal-100/95' : ''
        }`}
      >
        {/* Full-card animated insects layer (8 insects) behind text for Dirty rooms */}
        {isDirty && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {[
              'animate-bug-a text-purple-900/80 w-3.5 h-3.5',
              'animate-bug-b text-purple-800/75 w-3 h-3',
              'animate-bug-c text-fuchsia-900/80 w-3.5 h-3.5',
              'animate-bug-d text-purple-950/70 w-3 h-3',
              'animate-bug-e text-purple-700/80 w-3.5 h-3.5',
              'animate-bug-f text-fuchsia-800/75 w-3 h-3',
              'animate-bug-g text-purple-900/75 w-3.5 h-3.5',
              'animate-bug-h text-purple-950/80 w-3 h-3',
            ].map((cls, idx) => (
              <svg
                key={idx}
                viewBox="0 0 24 24"
                className={`absolute ${cls}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M8 2l1.88 1.88" />
                <path d="M14.12 3.88L16 2" />
                <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" />
                <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" />
                <path d="M12 20v-9" />
                <path d="M6.53 9C4.6 8.8 3 7.1 3 5" />
                <path d="M6 13H2" />
                <path d="M3 21c0-2.1 1.7-3.9 3.8-4" />
                <path d="M20.97 5c0 2.1-1.6 3.8-3.5 4" />
                <path d="M22 13h-4" />
                <path d="M17.2 17c2.1.1 3.8 1.9 3.8 4" />
              </svg>
            ))}
          </div>
        )}

        {/* Top-right compact corner controls (checkbox / badge / departing guest) */}
        <div className="relative z-10 flex w-full items-center justify-center gap-1 min-w-0">
          {room.departingGuest && (
            <button
              type="button"
              title={`Departing guest: ${room.departingGuest.guestName} (Checkout ${room.departingGuest.checkOutDate}) — Click to open Check-In Details, Services & Check-Out`}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/folio/${room.departingGuest!.bookingId}`);
              }}
              className={`px-1 py-0.5 rounded-full text-[10px] leading-none border shadow-xs cursor-pointer transition-transform hover:scale-110 ${
                room.departingGuest.isOverdue
                  ? 'bg-rose-600 text-white border-rose-800 animate-pulse'
                  : 'bg-pink-100 text-pink-900 border-pink-500 hover:bg-pink-200'
              }`}
            >
              👤
            </button>
          )}
          <span className="text-[13px] font-bold leading-tight text-center flex items-baseline justify-center gap-1 min-w-0">
            <span className="shrink-0">{room.roomNumber}</span>
            <span className="font-semibold text-[10px] opacity-80 truncate">{room.roomType}</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {isAvailable || isDirty ? (
              <>
                {isDirty && (
                  <span className="text-[8px] font-bold px-1 py-0.5 leading-none rounded bg-purple-700 text-white shrink-0">
                    DIRTY
                  </span>
                )}
                <input
                  type="checkbox"
                  checked={isChecked}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => toggleRoom(room.id)}
                  title={
                    isDirty
                      ? `Room ${room.roomNumber} is Available (Needs Cleaning) — click to select`
                      : `Select Room ${room.roomNumber}`
                  }
                  className={`w-3.5 h-3.5 cursor-pointer shrink-0 ${
                    isDirty ? 'accent-purple-800' : 'accent-emerald-800'
                  }`}
                />
              </>
            ) : (
              <span
                className={`text-[9px] font-bold px-1 py-0.5 leading-none rounded shrink-0 ${
                  isBooked ? 'bg-amber-600 text-white' : 'bg-pink-600 text-white'
                }`}
              >
                {isBooked ? 'BKD' : 'IN'}
              </span>
            )}
          </div>
        </div>

        {isDirty ? (
          <div className="relative z-10 mt-1 h-5 w-full">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleMarkClean(room.id);
              }}
              className="z-20 opacity-0 group-hover:opacity-100 transition-opacity absolute inset-0 bg-emerald-700 hover:bg-emerald-800 text-white text-[9.5px] leading-none font-bold rounded flex items-center justify-center whitespace-nowrap px-1 shadow-sm cursor-pointer"
            >
              Mark as Clean
            </button>
          </div>
        ) : room.guestName ? (
          <div className="relative z-10 mt-0.5 text-[11px] font-medium opacity-85 truncate leading-tight text-center max-w-full">
            {room.guestName}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="w-full min-h-[calc(100vh-4.25rem)] flex flex-col gap-2.5">
      {/* Top Toolbar: Left = Search | Center = Status Counters | Right = Date Controls */}
      <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs shrink-0">
        {/* Highlighted Smart Search Bar with Guest & Room Suggestions (Left) */}
        <div className="relative">
          <Search className="w-4 h-4 text-emerald-700 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={quickSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchFocused(false);
            }}
            onChange={(e) => {
              setQuickSearch(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Search room, guest, mobile, bkd, in..."
            className="pl-9 pr-8 py-1.5 rounded-xl border-2 border-emerald-500/80 bg-white text-xs sm:text-sm font-medium text-slate-900 placeholder-slate-400 w-64 sm:w-80 shadow-sm focus:outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-500/20"
          />
          {quickSearch && (
            <button
              type="button"
              onClick={() => setQuickSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {searchFocused && matchingRoomSuggestions.length > 0 && (
            <div className="absolute left-0 mt-1.5 w-80 sm:w-96 bg-white rounded-xl border border-emerald-200 shadow-2xl z-50 overflow-hidden text-xs">
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-1.5 bg-white sticky top-0">
                  Matching Rooms &amp; Guests
                </div>
                {matchingRoomSuggestions.map((r) => (
                  <div
                    key={r.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setQuickSearch(r.guestName || r.roomNumber);
                      setSearchFocused(false);
                    }}
                    className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-emerald-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        Room {r.roomNumber} ({r.roomType})
                        {r.guestName ? ` — ${r.guestName}` : ''}
                      </div>
                      {(r.arrivalCustomerMobile || r.bookedByMobile) && (
                        <div className="text-[10px] text-slate-500">
                          Mob: {r.arrivalCustomerMobile || r.bookedByMobile}
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        r.availability === 'CHECKED_IN'
                          ? 'bg-pink-100 text-pink-800'
                          : r.availability === 'BOOKED'
                            ? 'bg-amber-100 text-amber-800'
                            : r.availability === 'DIRTY'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {r.availability === 'CHECKED_IN'
                        ? 'IN'
                        : r.availability === 'BOOKED'
                          ? 'BKD'
                          : r.availability === 'DIRTY'
                            ? 'DIRTY'
                            : 'AVL'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Clickable Status Counters (Center Pill Badges) */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm">
          <button
            type="button"
            onClick={() => setStatusFilter((f) => (f === 'AVAILABLE' ? 'ALL' : 'AVAILABLE'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-900 font-semibold cursor-pointer transition-all ${
              statusFilter === 'AVAILABLE' ? 'ring-2 ring-emerald-600 shadow-sm' : 'hover:bg-emerald-200/70'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>Available</span>
            <strong>{data?.stats.availableCount ?? 0}</strong>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter((f) => (f === 'BOOKED' ? 'ALL' : 'BOOKED'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100/85 text-amber-900 font-semibold cursor-pointer transition-all ${
              statusFilter === 'BOOKED' ? 'ring-2 ring-amber-600 shadow-sm' : 'hover:bg-amber-200/70'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span>Booked</span>
            <strong>{data?.stats.bookedCount ?? 0}</strong>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter((f) => (f === 'CHECKED_IN' ? 'ALL' : 'CHECKED_IN'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100/85 text-rose-900 font-semibold cursor-pointer transition-all ${
              statusFilter === 'CHECKED_IN' ? 'ring-2 ring-rose-600 shadow-sm' : 'hover:bg-rose-200/70'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span>Checked In</span>
            <strong>{data?.stats.occupiedCount ?? 0}</strong>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter((f) => (f === 'DIRTY' ? 'ALL' : 'DIRTY'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100/85 text-purple-900 font-semibold cursor-pointer transition-all ${
              statusFilter === 'DIRTY' ? 'ring-2 ring-purple-600 shadow-sm' : 'hover:bg-purple-200/70'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
            <span>Dirty</span>
            <strong>{data?.stats.dirtyCount ?? 0}</strong>
          </button>
        </div>

        {/* Date Controls (Right - avoids '<' looking like a Back button) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDays(d, -1))}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-600"
            title="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDays(d, 1))}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-600"
            title="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <BoldDatePicker
            value={selectedDate}
            onChange={(next) => {
              setSelectedDate(next);
              setSelectedRoomIds([]);
            }}
            className="bg-slate-50"
          />
          <button
            type="button"
            onClick={() => setSelectedDate(todayStr())}
            className="px-3 py-1.5 rounded border border-slate-200 text-xs font-semibold hover:bg-slate-100"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => void refetch()}
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-600"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Action Buttons (Centered) */}
        <div className="w-full flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={handleBookRoom}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1C4E4F] hover:bg-[#163d3e] text-white font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Book Room ({selectedRoomIds.length})
          </button>
          <button
            type="button"
            onClick={handleCheckIn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            Check In
          </button>
          <button
            type="button"
            disabled={inhouseBusy}
            onClick={handleBookInhouse}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <BedDouble className="w-4 h-4" />
            {inhouseBusy ? 'Booking...' : 'Book Inhouse'}
          </button>
          <button
            type="button"
            onClick={handleBookHall}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
          >
            <PartyPopper className="w-4 h-4" />
            Book Hall ({selectedHallSlots.length})
          </button>
          <button
            type="button"
            onClick={() => navigate('/customers')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            Customer
          </button>
        </div>
      </div>

      {/* Main Full-Width & Full-Height Grid */}
      {isLoading ? (
        <div className="flex-1 bg-white rounded-xl border border-slate-200 p-8 flex items-center justify-center text-sm text-slate-500">
          Loading rooms...
        </div>
      ) : (
        <div className="flex-1 flex flex-col xl:flex-row gap-2.5 items-stretch">
          {/* Left (~77%): Rooms shrink very little when sidebar opens */}
          <div className="w-full xl:[flex:4_1_77%] min-w-0 flex flex-col gap-2.5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 flex-1">
              {/* Floor 1 */}
              <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs flex flex-col">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  FLOOR 1 ({roomsByFloor.floor1.length} ROOMS)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 flex-1">
                  {roomsByFloor.floor1.map(renderRoomCard)}
                </div>
              </div>

              {/* Floor 2 */}
              <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs flex flex-col">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  FLOOR 2 ({roomsByFloor.floor2.length} ROOMS)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 flex-1">
                  {roomsByFloor.floor2.map(renderRoomCard)}
                </div>
              </div>
            </div>

            {/* Floor 3 (20 Rooms -> 10 columns x 2 rows) */}
            <div className="bg-white rounded-lg border border-slate-200 p-2.5 shadow-2xs flex-1 flex flex-col">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                FLOOR 3 ({roomsByFloor.floor3.length} ROOMS)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-1.5 flex-1">
                {roomsByFloor.floor3.map(renderRoomCard)}
              </div>
            </div>

            {/* Floor 4 (15 Rooms -> 8 columns x 2 rows) */}
            <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs flex-1 flex flex-col">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                FLOOR 4 ({roomsByFloor.floor4.length} ROOMS)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 flex-1">
                {roomsByFloor.floor4.map(renderRoomCard)}
              </div>
            </div>
          </div>

          {/* Right (~23%): Banquet Halls absorbs 6x more shrink when sidebar opens */}
          <div className="w-full xl:[flex:1_6_23%] xl:min-w-[165px] flex flex-col transition-all duration-200">
            <div className="bg-white rounded-lg border border-slate-200 p-2.5 shadow-2xs flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-1.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  BANQUET HALLS (3 SHIFTS)
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/halls')}
                  className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Party Mngmnt
                </button>
              </div>
              <div className="flex-1 flex flex-col justify-between gap-1.5">
                {(data?.halls ?? []).map((hall) => (
                  <div
                    key={hall.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1 space-y-1"
                  >
                    <div className="text-[11px] font-extrabold text-slate-800 text-center uppercase tracking-wide truncate leading-tight">
                      {hall.name}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {hall.shifts.map((s, idx) => {
                        const isChecked = selectedHallSlots.some(
                          (x) => x.hallId === hall.id && x.shift === s.shift,
                        );
                        const isDirty = Boolean(s.dirty);
                        const isBooked = s.booked && s.status !== 'CHECKED_IN';
                        const isCheckedIn = s.booked && s.status === 'CHECKED_IN';
                        const isAvailable = !s.booked && !isDirty;

                        const btnColors = isAvailable
                          ? 'bg-[#1f4d36] hover:bg-[#193f2c] border-2 border-[#6b4423] text-white'
                          : isDirty
                            ? 'bg-purple-200 border-purple-700 hover:bg-purple-300 text-purple-950'
                            : isBooked
                              ? 'bg-amber-200 border-amber-600 hover:bg-amber-300 text-amber-950'
                              : 'bg-pink-200 border-pink-600 hover:bg-pink-300 text-pink-950';

                        return (
                          <div
                            key={s.shift}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              if (isDirty) return;
                              if (s.booked && s.bookingId) {
                                navigate(`/halls?bookingId=${s.bookingId}`);
                              } else {
                                toggleHallSlot(hall, s.shift);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (isDirty) return;
                                if (s.booked && s.bookingId) navigate(`/halls?bookingId=${s.bookingId}`);
                                else toggleHallSlot(hall, s.shift);
                              }
                            }}
                            onMouseEnter={(e) => {
                              if (hoverTimerRef.current !== null) {
                                window.clearTimeout(hoverTimerRef.current);
                              }
                              if (s.booked && !isDirty) {
                                const rect = e.currentTarget.getBoundingClientRect();
                                const x = Math.min(rect.left, window.innerWidth - 320);
                                const y =
                                  rect.bottom + 8 > window.innerHeight - 200
                                    ? rect.top - 180
                                    : rect.bottom + 8;
                                hoverTimerRef.current = window.setTimeout(() => {
                                  setHoveredHall({ hall, shift: s, x, y });
                                }, 500);
                              }
                            }}
                            onMouseLeave={() => {
                              if (hoverTimerRef.current !== null) {
                                window.clearTimeout(hoverTimerRef.current);
                                hoverTimerRef.current = null;
                              }
                              setHoveredHall(null);
                            }}
                            className={`group relative room-card-btn rounded-md border px-1.5 py-1.5 select-none flex items-center justify-between gap-1 cursor-pointer overflow-hidden min-h-[36px] ${btnColors} ${
                              isChecked ? 'ring-2 ring-blue-600' : ''
                            }`}
                          >
                            {isDirty && (
                              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                                {[
                                  'animate-bug-a text-purple-900/80 w-2.5 h-2.5',
                                  'animate-bug-c text-fuchsia-900/80 w-2.5 h-2.5',
                                  'animate-bug-e text-purple-700/80 w-2.5 h-2.5',
                                  'animate-bug-g text-purple-900/75 w-2.5 h-2.5',
                                ].map((cls, bIdx) => (
                                  <svg
                                    key={bIdx}
                                    viewBox="0 0 24 24"
                                    className={`absolute ${cls}`}
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M8 2l1.88 1.88" />
                                    <path d="M14.12 3.88L16 2" />
                                    <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" />
                                    <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" />
                                  </svg>
                                ))}
                              </div>
                            )}

                            <span className="relative z-10 text-[11px] font-extrabold leading-none">
                              S{idx + 1}
                            </span>

                            {isAvailable ? (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => toggleHallSlot(hall, s.shift)}
                                className="relative z-10 w-3 h-3 accent-emerald-800 cursor-pointer shrink-0"
                              />
                            ) : isDirty ? (
                              <span className="relative z-10 text-[8px] font-bold px-1 py-0.5 leading-none rounded bg-purple-700 text-white">
                                DIRTY
                              </span>
                            ) : (
                              <span
                                className={`relative z-10 text-[8px] font-bold px-1 py-0.5 leading-none rounded ${
                                  isBooked ? 'bg-amber-600 text-white' : 'bg-pink-600 text-white'
                                }`}
                              >
                                {isBooked ? 'BKD' : isCheckedIn ? 'IN' : 'BKD'}
                              </span>
                            )}

                            {isDirty && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleMarkHallClean(hall.id, s.shift);
                                }}
                                className="opacity-0 group-hover:opacity-100 transition-opacity absolute inset-0 z-20 flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-bold cursor-pointer"
                              >
                                Clean
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Full-Width Half-and-Half Section: Online Food Orders + Tasks */}
      {!isLoading && (
        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {/* Online Food Orders (50%) */}
          <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs h-48 flex flex-col">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-slate-500" />
                ONLINE FOOD ORDERS
              </h2>
              <button
                type="button"
                onClick={() => navigate('/restaurant')}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Open POS
              </button>
            </div>
            {(data?.externalOrders ?? []).length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                No online orders for <strong className="ml-1 text-slate-600">{formatDateDDMMMYYYY(selectedDate)}</strong>
              </div>
            ) : (
              <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                {data?.externalOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-slate-50 border border-slate-100"
                  >
                    <span className="truncate">
                      <strong className="text-orange-600">{o.platform}</strong> #{o.externalOrderId} • {o.customerName}
                    </span>
                    <span className="font-bold shrink-0">₹{o.billValue}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tasks (50%) */}
          <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs h-48 flex flex-col">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                TASKS FOR {formatDateDDMMMYYYY(selectedDate)}
              </h2>
              <button
                type="button"
                onClick={() => navigate('/operations')}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Manage Tasks
              </button>
            </div>
            {(data?.tasks ?? []).length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400 gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-slate-300" />
                No tasks for <strong className="text-slate-600">{formatDateDDMMMYYYY(selectedDate)}</strong>
              </div>
            ) : (
              <ul className="flex-1 space-y-1.5 text-xs overflow-y-auto pr-1">
                {data?.tasks.map((t) => (
                  <li key={t.id} className="px-2.5 py-1.5 rounded bg-amber-50 border border-amber-100">
                    {t.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Book Inhouse Confirmation Modal */}
      {confirmInhouseOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Confirm Inhouse Room Lock</h3>
              <button
                type="button"
                onClick={() => setConfirmInhouseOpen(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#7c2d12] hover:bg-[#5c1d0c] text-white text-sm font-bold shadow-sm cursor-pointer"
              >
                Close <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
            <div className="space-y-2 text-sm text-slate-700">
              <p>
                Lock all <strong>{remainingAvailableRooms.length}</strong> remaining available rooms
                for <strong>{formatDateDDMMMYYYY(selectedDate)}</strong> so online OTA / ResAvenue
                bookings are blocked?
              </p>
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-0.5">
                <div><strong>Guest Name:</strong> Amitash inhouse</div>
                <div><strong>Mobile No:</strong> 1234567890</div>
                <div><strong>Check-In:</strong> {formatDateDDMMMYYYY(selectedDate)} → <strong>Check-Out:</strong> {formatDateDDMMMYYYY(addDays(selectedDate, 1))}</div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmInhouseOpen(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={inhouseBusy}
                onClick={() => void confirmBookAllInhouse()}
                className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {inhouseBusy ? 'Locking Rooms...' : `Confirm Lock (${remainingAvailableRooms.length} Rooms)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selection Required Square Modal */}
      {selectionError && (
        <div
          onClick={() => setSelectionError(null)}
          className="no-print fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-emerald-200 w-80 h-80 p-6 flex flex-col items-center justify-between text-center animate-dock-in"
          >
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center text-emerald-700 mt-1">
              {selectionError.kind === 'hall' ? (
                <PartyPopper className="w-8 h-8" />
              ) : (
                <BedDouble className="w-8 h-8" />
              )}
            </div>

            <div className="space-y-2 px-1">
              <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {selectionError.title}
              </h3>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                {selectionError.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectionError(null)}
              className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm cursor-pointer transition-colors"
            >
              OK, Got It
            </button>
          </div>
        </div>
      )}

      {/* Hover Details Card for Booked / Checked-In Hall Shift */}
      {hoveredHall && (
        <div
          style={{ left: Math.max(12, hoveredHall.x), top: Math.max(12, hoveredHall.y) }}
          className="fixed z-50 w-72 pointer-events-none rounded-xl bg-slate-900/95 backdrop-blur-md text-white shadow-2xl border border-slate-700 overflow-hidden text-xs"
        >
          <div
            className={`px-3.5 py-2 flex items-center justify-between ${
              hoveredHall.shift.status === 'CHECKED_IN' ? 'bg-rose-600' : 'bg-amber-600'
            }`}
          >
            <div className="font-bold text-sm">
              {hoveredHall.hall.name} ({hoveredHall.shift.shift} Shift)
            </div>
            <span className="px-2 py-0.5 rounded-full bg-black/25 text-[11px] font-semibold">
              {hoveredHall.shift.status === 'CHECKED_IN' ? 'In-Progress' : 'Booked'}
            </span>
          </div>
          <div className="p-3 space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Guest:</span>
              <strong>{hoveredHall.shift.customerName || '--'}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Mobile:</span>
              <span>{hoveredHall.shift.customerMobile || '--'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Function:</span>
              <strong>{hoveredHall.shift.typeOfFunction || 'Others'}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Timing:</span>
              <span>
                {hoveredHall.shift.startTime || '10:00 AM'} - {hoveredHall.shift.endTime || '04:00 PM'}
              </span>
            </div>
            <div className="flex justify-between gap-2 pt-1 border-t border-slate-700/80">
              <span>
                Bill: <strong className="text-amber-300">₹{hoveredHall.shift.minGuaranteedAmount ?? hoveredHall.hall.rate}</strong>
              </span>
              <span>
                Paid: <strong className="text-emerald-400">₹{hoveredHall.shift.paidAmount ?? 0}</strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Innovative Floating Hover Details Card for Booked / Checked-In Rooms */}
      {hoveredRoom && (
        <div
          style={{ left: Math.max(12, hoveredRoom.x), top: Math.max(12, hoveredRoom.y) }}
          className="fixed z-50 w-80 pointer-events-none rounded-xl bg-slate-900/95 backdrop-blur-md text-white shadow-2xl border border-slate-700 overflow-hidden text-xs"
        >
          <div
            className={`px-3.5 py-2 flex items-center justify-between ${
              hoveredRoom.room.availability === 'CHECKED_IN' ? 'bg-rose-600' : 'bg-amber-600'
            }`}
          >
            <div className="font-bold text-sm">
              Room {hoveredRoom.room.roomNumber} ({hoveredRoom.room.roomType})
            </div>
            <span className="px-2 py-0.5 rounded-full bg-black/25 text-[11px] font-semibold">
              {hoveredRoom.room.availability === 'CHECKED_IN'
                ? hoveredRoom.room.isOverstay
                  ? 'Continue (Checkout Due)'
                  : 'Checked-In'
                : 'Booked'}{' '}
              • {hoveredRoom.room.source || 'SELF'}
            </span>
          </div>
          <div className="p-3.5 space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Guest:</span>
              <strong className="text-right">
                {hoveredRoom.room.guestName}
                {hoveredRoom.room.arrivalCustomerMobile
                  ? ` (${hoveredRoom.room.arrivalCustomerMobile})`
                  : ''}
              </strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Booked By:</span>
              <span className="text-right">
                {hoveredRoom.room.bookedByName}
                {hoveredRoom.room.bookedByMobile ? ` (${hoveredRoom.room.bookedByMobile})` : ''}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 bg-white/5 rounded-lg p-2">
              <div>
                <div className="text-slate-400 text-[11px]">Check-In</div>
                <div className="font-bold">
                  {formatDateDDMMMYYYY(hoveredRoom.room.checkInDate)} {hoveredRoom.room.checkInTime || ''}
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[11px]">Check-Out</div>
                <div className="font-bold">{formatDateDDMMMYYYY(hoveredRoom.room.checkOutDate)}</div>
              </div>
            </div>
            <div className="flex justify-between gap-2 pt-1 border-t border-slate-700/80">
              <span>
                Plan: <strong>{hoveredRoom.room.mealPlan || 'EP'}</strong>
              </span>
              <span>
                Rate: <strong className="text-amber-300">₹{hoveredRoom.room.rateCharged ?? hoveredRoom.room.baseRate}</strong>
              </span>
              <span>
                Paid: <strong className="text-emerald-400">₹{hoveredRoom.room.paidAmount ?? 0}</strong>
              </span>
            </div>
            <div className="text-[11px] text-slate-400 flex justify-between pt-0.5">
              <span>Code: {hoveredRoom.room.arrivalCode}</span>
              <span>Click to open details →</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
