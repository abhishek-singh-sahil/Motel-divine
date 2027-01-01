import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Clock, RefreshCw } from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';
import ShiftInterchangeModal from '../components/ShiftInterchangeModal';
import { formatDateDDMMMYYYY } from '../utils/dates';

interface WaitingBookingRow {
  id: string;
  arrivalCode: string;
  source: string;
  status: string;
  bookedByName: string;
  bookedByMobile: string;
  arrivalCustomerName: string;
  arrivalCustomerMobile: string;
  checkInDate: string;
  checkOutDate: string;
  totalRoomAmount: number;
  paidAmount: number;
  waitingPrevRoomLabel: string;
  waitingPrevRoomCategory: string;
  waitingSince: string | null;
  voucherNumber: number | null;
  customer?: { portalCode: string | null } | null;
}

function formatWaitingTime(iso: string | null) {
  if (!iso) return '--';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '--';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export default function WaitingAreaPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['waiting-area'],
    queryFn: () =>
      apiFetch<{ bookings: WaitingBookingRow[]; count: number }>('/api/bookings/waiting-area'),
  });

  useEffect(() => {
    if (!socket) return;
    const onUpdate = () => {
      void queryClient.invalidateQueries({ queryKey: ['waiting-area'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['header-counts'] });
    };
    socket.on('waiting-area:updated', onUpdate);
    socket.on('rooms:updated', onUpdate);
    socket.on('booking:updated', onUpdate);
    return () => {
      socket.off('waiting-area:updated', onUpdate);
      socket.off('rooms:updated', onUpdate);
      socket.off('booking:updated', onUpdate);
    };
  }, [socket, queryClient]);

  const rows = data?.bookings ?? [];

  const showToast = (msg?: string) => {
    if (!msg) return;
    setToast(msg);
    window.setTimeout(() => setToast(''), 3000);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#34251e] text-amber-300 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              Waiting Area
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-black">
                {rows.length}
              </span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/home')}
            className="px-3 py-1.5 rounded-lg bg-[#34251e] hover:bg-[#49352a] text-[#f7f3ec] text-xs font-bold cursor-pointer"
          >
            Room Grid
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold shadow-sm">
          {toast}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading waiting area...</div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Clock className="w-8 h-8 mx-auto text-slate-300" />
            <div className="text-sm font-bold text-slate-700">Waiting Area is empty</div>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Waiting area bookings"
            className="waiting-table-wrap"
          >
            <table className="waiting-table w-full text-xs">
              <thead className="bg-[#f7f3ec] border-b border-[#d4c0a5] text-[#34251e] sticky top-0 z-10">
                <tr>
                  <th className="p-3 text-left font-extrabold">Prev Room</th>
                  <th className="p-3 text-left font-extrabold">Guest</th>
                  <th className="p-3 text-left font-extrabold">Category</th>
                  <th className="p-3 text-left font-extrabold">Check-In → Out</th>
                  <th className="p-3 text-right font-extrabold">Rent / Paid</th>
                  <th className="p-3 text-left font-extrabold">Moved At</th>
                  <th className="p-3 text-right font-extrabold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((b) => {
                  const guestName = b.arrivalCustomerName || b.bookedByName;
                  const guestMobile = b.arrivalCustomerMobile || b.bookedByMobile;
                  const balance = Math.round((b.totalRoomAmount - b.paidAmount) * 100) / 100;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setActiveBookingId(b.id)}
                      className="hover:bg-amber-50/75 cursor-pointer transition-colors"
                    >
                      <td data-label="Prev Room" className="p-3">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-amber-200 text-amber-950 border border-amber-400 font-black text-xs">
                          {b.waitingPrevRoomLabel || 'NA'}
                        </span>
                      </td>
                      <td data-label="Guest" className="p-3">
                        <div className="font-extrabold text-slate-900">{guestName}</div>
                        <div className="text-[11px] text-slate-500">
                          {guestMobile || b.arrivalCode} · {b.source}
                        </div>
                      </td>
                      <td data-label="Category" className="p-3 font-semibold text-slate-700">
                        {b.waitingPrevRoomCategory || '—'}
                      </td>
                      <td data-label="Dates" className="p-3 font-medium text-slate-800 whitespace-nowrap">
                        {formatDateDDMMMYYYY(b.checkInDate)} → {formatDateDDMMMYYYY(b.checkOutDate)}
                      </td>
                      <td data-label="Rent / Paid" className="p-3 text-right tabular-nums whitespace-nowrap">
                        <div className="font-extrabold text-slate-900">
                          ₹{b.totalRoomAmount.toFixed(0)} /{' '}
                          <span className="text-emerald-700">₹{b.paidAmount.toFixed(0)}</span>
                        </div>
                        {Math.abs(balance) >= 1 && (
                          <div className={`text-[10px] font-bold ${balance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {balance > 0 ? `Due ₹${balance.toFixed(0)}` : `Credit ₹${Math.abs(balance).toFixed(0)}`}
                          </div>
                        )}
                      </td>
                      <td data-label="Moved At" className="p-3 text-slate-600 whitespace-nowrap">
                        {formatWaitingTime(b.waitingSince)}
                      </td>
                      <td data-label="Action" className="p-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveBookingId(b.id);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" /> Assign Room
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ShiftInterchangeModal
        bookingId={activeBookingId}
        onClose={() => setActiveBookingId(null)}
        onSuccess={showToast}
        showWaitingAreaButton={false}
      />
    </div>
  );
}
