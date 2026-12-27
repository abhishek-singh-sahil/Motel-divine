import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Printer } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface ReportSummary {
  totals: {
    roomRevenue: number;
    hallRevenue: number;
    restaurantRevenue: number;
    externalFoodRevenue: number;
    barRevenue: number;
    totalRevenue: number;
    totalExpenses: number;
    netFlow: number;
    totalCgst: number;
    totalSgst: number;
  };
  invoices: {
    id: string;
    invoiceNumber: string;
    invoiceType: string;
    customerName: string;
    cgst: number;
    sgst: number;
    grandTotal: number;
    issuedDate: string;
  }[];
}

export default function ReportsPage() {
  const [from, setFrom] = useState(todayStr);
  const [to, setTo] = useState(todayStr);

  const { data } = useQuery({
    queryKey: ['reports-summary', from, to],
    queryFn: () =>
      apiFetch<ReportSummary>(`/api/finance/reports/summary?from=${from}&to=${to}`),
  });

  const t = data?.totals;

  return (
    <div className="space-y-4">
      <div className="no-print bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-indigo-600" />
          <h1 className="text-base font-bold text-slate-800">
            Reports, Tax & Revenue Analytics
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded"
          />
          <span>to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-900 text-white font-semibold"
          >
            <Printer className="w-3.5 h-3.5" /> Print Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Room Revenue</div>
          <div className="text-lg font-bold">₹{(t?.roomRevenue ?? 0).toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Restaurant + Online Food</div>
          <div className="text-lg font-bold">
            ₹{((t?.restaurantRevenue ?? 0) + (t?.externalFoodRevenue ?? 0)).toFixed(2)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Hall + Bar Revenue</div>
          <div className="text-lg font-bold">
            ₹{((t?.hallRevenue ?? 0) + (t?.barRevenue ?? 0)).toFixed(2)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <div className="text-slate-500">Net Cash Flow</div>
          <div className="text-lg font-bold text-emerald-700">
            ₹{(t?.netFlow ?? 0).toFixed(2)}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <div className="p-3 bg-slate-100 text-xs font-bold flex justify-between">
          <span>Master / Checkout & GST Report</span>
          <span>
            CGST: ₹{(t?.totalCgst ?? 0).toFixed(2)} | SGST: ₹{(t?.totalSgst ?? 0).toFixed(2)}
          </span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="p-2 text-left">Date</th>
              <th className="p-2 text-left">Invoice No</th>
              <th className="p-2 text-left">Type</th>
              <th className="p-2 text-left">Customer</th>
              <th className="p-2 text-right">CGST</th>
              <th className="p-2 text-right">SGST</th>
              <th className="p-2 text-right">Grand Total</th>
            </tr>
          </thead>
          <tbody>
            {(data?.invoices ?? []).map((inv) => (
              <tr key={inv.id} className="border-t border-slate-100">
                <td className="p-2">{inv.issuedDate}</td>
                <td className="p-2 font-mono">{inv.invoiceNumber}</td>
                <td className="p-2">{inv.invoiceType}</td>
                <td className="p-2">{inv.customerName}</td>
                <td className="p-2 text-right">₹{inv.cgst.toFixed(2)}</td>
                <td className="p-2 text-right">₹{inv.sgst.toFixed(2)}</td>
                <td className="p-2 text-right font-bold">₹{inv.grandTotal.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
