import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/apiClient';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface CompleteDataResp {
  date: string;
  kpis: {
    externalFoodSales: number;
    restaurantSales: number;
    totalFoodSales: number;
    roomsOccupiedCount: number;
    roomRentTotal: number;
    arr: number;
    totalDailyRevenue: number;
  };
  checkedInBookings: { id: string; bookedByName: string; source: string; totalRoomAmount: number }[];
  upcomingBookings: { id: string; bookedByName: string; checkInDate: string; source: string }[];
  leads: { id: string; guestName: string; phone: string; status: string }[];
}

export default function CompleteDataPage() {
  const [date, setDate] = useState(todayStr);

  const { data } = useQuery({
    queryKey: ['complete-data', date],
    queryFn: () => apiFetch<CompleteDataResp>(`/api/crm/complete-data?date=${date}`),
  });

  const k = data?.kpis;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200">
        <h1 className="text-lg font-bold text-slate-800">Complete Data & Daily Statistics</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-2.5 py-1.5 border border-slate-300 rounded text-xs font-semibold"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Rooms Occupied</div>
          <div className="text-lg font-bold">{k?.roomsOccupiedCount ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Room Rent</div>
          <div className="text-lg font-bold">₹{k?.roomRentTotal ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">ARR</div>
          <div className="text-lg font-bold">₹{k?.arr ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Online Food Sales</div>
          <div className="text-lg font-bold">₹{k?.externalFoodSales ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Total Food Sales</div>
          <div className="text-lg font-bold">₹{k?.totalFoodSales ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Total Daily Revenue</div>
          <div className="text-lg font-bold text-emerald-700">₹{k?.totalDailyRevenue ?? 0}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="font-bold mb-2">Direct Checked-In ({data?.checkedInBookings.length ?? 0})</div>
          {(data?.checkedInBookings ?? []).map((b) => (
            <div key={b.id} className="flex justify-between py-1 border-t border-slate-100">
              <span>{b.bookedByName} ({b.source})</span>
              <span className="font-bold">₹{b.totalRoomAmount}</span>
            </div>
          ))}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="font-bold mb-2">Future Room Bookings ({data?.upcomingBookings.length ?? 0})</div>
          {(data?.upcomingBookings ?? []).map((b) => (
            <div key={b.id} className="flex justify-between py-1 border-t border-slate-100">
              <span>{b.bookedByName}</span>
              <span>{b.checkInDate}</span>
            </div>
          ))}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="font-bold mb-2">WhatsApp / Enquiry Leads ({data?.leads.length ?? 0})</div>
          {(data?.leads ?? []).map((l) => (
            <div key={l.id} className="flex justify-between py-1 border-t border-slate-100">
              <span>{l.guestName}</span>
              <span className="font-mono">{l.phone}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
