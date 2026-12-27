import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface CheckedInBooking {
  id: string;
  arrivalCode: string;
  arrivalCustomerName: string;
  bookedByName: string;
  bookedByMobile: string;
  checkInDate: string;
  checkOutDate: string;
  totalRoomAmount: number;
  paidAmount: number;
  rooms: { room: { roomNumber: string } }[];
}

export default function CheckOutPage() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['checked-in-list'],
    queryFn: () => apiFetch<{ bookings: CheckedInBooking[] }>('/api/bookings?status=CHECKED_IN'),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
        <LogOut className="w-5 h-5 text-rose-600" />
        Checked-In Rooms Ready for Check-Out
      </h1>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading...</div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2.5 text-left">Code</th>
                <th className="p-2.5 text-left">Guest Name</th>
                <th className="p-2.5 text-left">Mobile</th>
                <th className="p-2.5 text-left">Rooms</th>
                <th className="p-2.5 text-left">Dates</th>
                <th className="p-2.5 text-right">Room Total</th>
                <th className="p-2.5 text-right">Paid</th>
                <th className="p-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(data?.bookings ?? []).map((b) => (
                <tr key={b.id} className="border-t border-slate-200">
                  <td className="p-2.5 font-mono">{b.arrivalCode}</td>
                  <td className="p-2.5 font-semibold">{b.arrivalCustomerName || b.bookedByName}</td>
                  <td className="p-2.5">{b.bookedByMobile}</td>
                  <td className="p-2.5 font-bold">
                    {Array.from(new Set(b.rooms.map((r) => r.room.roomNumber))).join(', ')}
                  </td>
                  <td className="p-2.5">
                    {b.checkInDate} → {b.checkOutDate}
                  </td>
                  <td className="p-2.5 text-right">₹{b.totalRoomAmount}</td>
                  <td className="p-2.5 text-right text-emerald-700 font-semibold">
                    ₹{b.paidAmount}
                  </td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(`/folio/${b.id}`)}
                      className="px-3 py-1 rounded bg-amber-500 text-slate-950 font-semibold hover:bg-amber-600 cursor-pointer"
                    >
                      Open Folio & Check Out
                    </button>
                  </td>
                </tr>
              ))}
              {(data?.bookings ?? []).length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-400">
                    No active checked-in rooms.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
