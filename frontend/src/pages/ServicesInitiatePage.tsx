import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ConciergeBell } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface CheckedInItem {
  id: string;
  arrivalCode: string;
  bookedByName: string;
  arrivalCustomerName: string;
  bookedByMobile: string;
  checkInDate: string;
  rooms: { room: { roomNumber: string; roomType: string } }[];
}

export default function ServicesInitiatePage() {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['services-checked-in'],
    queryFn: () => apiFetch<{ bookings: CheckedInItem[] }>('/api/bookings?status=CHECKED_IN'),
  });

  const handleContinue = () => {
    if (!selectedId) {
      alert('Please select a checked-in room first.');
      return;
    }
    navigate(`/folio/${selectedId}?tab=services`);
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
        <div>
          <h1 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <ConciergeBell className="w-5 h-5 text-blue-600" />
            Initiate Room Services (Checked-In Rooms)
          </h1>
          <p className="text-xs text-slate-500">
            Select a checked-in room and click Continue to Services to manage Meal/KOT, Misc, Advance, Discounts, and Checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={handleContinue}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
        >
          Continue to Services
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {isLoading ? (
          <div className="col-span-full p-8 text-center text-sm text-slate-500">Loading...</div>
        ) : (data?.bookings ?? []).length === 0 ? (
          <div className="col-span-full bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">
            No rooms are currently checked in.
          </div>
        ) : (
          (data?.bookings ?? []).map((b) => {
            const roomNums = Array.from(
              new Set(b.rooms.map((r) => `${r.room.roomNumber} (${r.room.roomType})`)),
            ).join(', ');
            const checked = selectedId === b.id;
            return (
              <div
                key={b.id}
                onClick={() => setSelectedId(b.id)}
                className={`rounded-xl border-2 p-3.5 cursor-pointer transition-all bg-white ${
                  checked ? 'border-blue-600 ring-2 ring-blue-100' : 'border-rose-200 hover:border-rose-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">{roomNums}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setSelectedId(b.id)}
                    className="w-4 h-4 accent-blue-600"
                  />
                </div>
                <div className="text-xs font-semibold text-rose-700 mt-1">
                  {b.arrivalCustomerName || b.bookedByName}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {b.bookedByMobile} • Check-In: {b.checkInDate}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
