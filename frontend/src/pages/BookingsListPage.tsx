import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Clock, Loader2, Search } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../services/apiClient';
import ShiftInterchangeModal from '../components/ShiftInterchangeModal';

interface BookingRow {
  id: string;
  arrivalCode: string;
  source: string;
  status: string;
  bookedByName: string;
  bookedByMobile: string;
  arrivalCustomerName: string;
  checkInDate: string;
  checkOutDate: string;
  totalRoomAmount: number;
  paidAmount: number;
  inWaitingArea?: boolean;
  waitingPrevRoomLabel?: string;
  waitingPrevRoomCategory?: string;
  rooms: { room: { roomNumber: string } }[];
}

export default function BookingsListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [shiftBookingId, setShiftBookingId] = useState<string | null>(null);
  const [waitingBusyId, setWaitingBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!socket) return;
    const onRefresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['bookings-list'] });
    };
    socket.on('rooms:updated', onRefresh);
    socket.on('waiting-area:updated', onRefresh);
    socket.on('booking:updated', onRefresh);
    return () => {
      socket.off('rooms:updated', onRefresh);
      socket.off('waiting-area:updated', onRefresh);
      socket.off('booking:updated', onRefresh);
    };
  }, [socket, queryClient]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['bookings-list', status, search],
    queryFn: () =>
      apiFetch<{ bookings: BookingRow[] }>(
        `/api/bookings?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`,
      ),
  });

  const handleCancel = async (id: string) => {
    if (!window.confirm('Cancel this booking?')) return;
    await apiFetch(`/api/bookings/${id}/cancel`, { method: 'POST' });
    await refetch();
  };

  const handleSendToWaiting = async (id: string) => {
    setWaitingBusyId(id);
    try {
      await apiFetch(`/api/bookings/${id}/send-to-waiting`, { method: 'POST' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['waiting-area'] }),
        queryClient.invalidateQueries({ queryKey: ['header-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['bookings-list'] }),
      ]);
      navigate('/home');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to move to Waiting Area');
    } finally {
      setWaitingBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-800">Booking Management</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {['', 'BOOKED', 'CHECKED_IN', 'WAITING', 'CHECKED_OUT', 'CANCELLED'].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setStatus(st)}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                status === st ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200'
              }`}
            >
              {st === 'WAITING' ? 'Waiting Area' : st || 'All Bookings'}
            </button>
          ))}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guest, code, phone..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading bookings...</div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2.5 text-left">Code</th>
                <th className="p-2.5 text-left">Source</th>
                <th className="p-2.5 text-left">Dates</th>
                <th className="p-2.5 text-left">Rooms</th>
                <th className="p-2.5 text-left">Booked By</th>
                <th className="p-2.5 text-left">Guest</th>
                <th className="p-2.5 text-left">Status</th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data?.bookings ?? []).map((b) => {
                const roomNumbers = Array.from(new Set(b.rooms.map((r) => r.room.roomNumber))).join(', ');
                const isActive = b.status === 'BOOKED' || b.status === 'CHECKED_IN';
                return (
                  <tr key={b.id} className="border-t border-slate-200 hover:bg-slate-50">
                    <td className="p-2.5 font-mono">{b.arrivalCode}</td>
                    <td className="p-2.5">{b.source}</td>
                    <td className="p-2.5 whitespace-nowrap">
                      {b.checkInDate} → {b.checkOutDate}
                    </td>
                    <td className="p-2.5 font-bold">
                      {b.inWaitingArea ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[11px]">
                          <Clock className="w-3 h-3" /> Waiting (Prev: {b.waitingPrevRoomLabel || 'NA'})
                        </span>
                      ) : (
                        roomNumbers || '—'
                      )}
                    </td>
                    <td className="p-2.5">{b.bookedByName}</td>
                    <td className="p-2.5">{b.arrivalCustomerName}</td>
                    <td className="p-2.5">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 font-semibold">
                        {b.status}
                      </span>
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {isActive && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShiftBookingId(b.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              {b.inWaitingArea ? 'Assign Room' : 'Shift / Interchange'}
                            </button>
                            {!b.inWaitingArea && (
                              <button
                                type="button"
                                disabled={waitingBusyId === b.id}
                                onClick={() => void handleSendToWaiting(b.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                              >
                                {waitingBusyId === b.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Clock className="w-3 h-3" />
                                )}
                                Waiting Area
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/folio/${b.id}`)}
                          className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                        >
                          View
                        </button>
                        {isActive && (
                          <button
                            type="button"
                            onClick={() => void handleCancel(b.id)}
                            className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ShiftInterchangeModal
        bookingId={shiftBookingId}
        onClose={() => setShiftBookingId(null)}
        onSuccess={() => void refetch()}
      />
    </div>
  );
}
