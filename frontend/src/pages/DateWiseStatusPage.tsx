import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface DateWiseResponse {
  date: string;
  roomRows: {
    roomNumber: string;
    roomType: string;
    status: string;
    guestSummary: string;
    rent: number;
    food: number;
    misc: number;
    advanceTotal: number;
    payable: number;
  }[];
  hallRows: {
    id: string;
    hallName: string;
    shift: string;
    customerName: string;
    customerMobile: string;
    costOfParty: number;
    paidAmount: number;
  }[];
}

export default function DateWiseStatusPage() {
  const [params] = useSearchParams();
  const [date, setDate] = useState(params.get('date') || todayStr());

  const { data, isLoading } = useQuery({
    queryKey: ['datewise-status', date],
    queryFn: () => apiFetch<DateWiseResponse>(`/api/dashboard/datewise-status?date=${date}`),
  });

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-bold text-slate-800">Date Wise Status</h1>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold"
          />
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
        >
          <Printer className="w-3.5 h-3.5" /> Print
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading...</div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2 text-left">Room No</th>
                <th className="p-2 text-left">Status</th>
                <th className="p-2 text-left">Arrival Customer (Booked By, Source)</th>
                <th className="p-2 text-right">Rent (₹)</th>
                <th className="p-2 text-right">Food (₹)</th>
                <th className="p-2 text-right">Misc (₹)</th>
                <th className="p-2 text-right">Advance (₹)</th>
                <th className="p-2 text-right">Payable (₹)</th>
              </tr>
            </thead>
            <tbody>
              {(data?.roomRows ?? []).map((r) => (
                <tr key={r.roomNumber} className="border-t border-slate-100">
                  <td className="p-2 font-bold">
                    {r.roomNumber} {r.roomType}
                  </td>
                  <td className="p-2">{r.status}</td>
                  <td className="p-2">{r.guestSummary}</td>
                  <td className="p-2 text-right">{r.rent}</td>
                  <td className="p-2 text-right">{r.food}</td>
                  <td className="p-2 text-right">{r.misc}</td>
                  <td className="p-2 text-right">{r.advanceTotal}</td>
                  <td className="p-2 text-right font-bold">{r.payable}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
