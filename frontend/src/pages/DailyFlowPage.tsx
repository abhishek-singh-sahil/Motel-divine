import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Lock, Printer, RefreshCw } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../services/apiClient';
import { formatDateDDMMMYYYY } from '../utils/dates';

function todayIstStr() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

interface DailyFlowResponse {
  date: string;
  prevDate: string;
  isClosed: boolean;
  closedAt: string | null;
  summary: {
    openingCash: number;
    totalCashIncoming: number;
    totalOnlineIncoming: number;
    totalOtaIncoming: number;
    openingPlusCash: number;
    totalExpense: number;
    totalAtCounter: number;
  };
  rows: {
    id: string;
    type: string;
    time: string;
    description: string;
    cashAmount: number;
    onlineAmount: number;
    onlineLabel: string;
    otaAmount: number;
  }[];
  editedOtaInvoices: {
    id: string;
    invoiceNumber: string;
    roomNo: string;
    customerName: string;
    previousAmount: number;
    updatedAmount: number;
    deltaAmount: number;
    gst: number;
    editedByName?: string;
    time?: string;
  }[];
  unpaidItems: { id: string; type: string; time: string; description: string; amount: number }[];
  udhaarItems: { id: string; type: string; time: string; description: string; amount: number }[];
  unCheckInList: {
    id: string;
    roomLabel: string;
    customerName: string;
    payAtHotel: number;
    description: string;
  }[];
  hallUnsettledList: {
    id: string;
    type: string;
    description: string;
    minGuaranteedBill: number;
  }[];
}

export default function DailyFlowPage() {
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [date, setDate] = useState(todayIstStr);
  const [activeDate, setActiveDate] = useState(todayIstStr);
  const lastIstRef = useRef(todayIstStr());
  const [closingNow, setClosingNow] = useState(false);
  const [editingOpening, setEditingOpening] = useState(false);
  const [openingInput, setOpeningInput] = useState('');
  const [notice, setNotice] = useState('');

  // Auto-switch Daily Flow at 00:00 AM IST with zero page reload
  useEffect(() => {
    const advanceIfNewIstDay = (forcedNewDate?: string) => {
      const nowIst = forcedNewDate || todayIstStr();
      if (nowIst === lastIstRef.current) return;
      const prevIst = lastIstRef.current;
      lastIstRef.current = nowIst;
      setDate((curr) => (curr === prevIst ? nowIst : curr));
      setActiveDate((curr) => {
        if (curr === prevIst) {
          setNotice(
            `New day started (${formatDateDDMMMYYYY(nowIst)}) — ${formatDateDDMMMYYYY(prevIst)}'s closing carried forward as today's opening!`,
          );
          window.setTimeout(() => setNotice(''), 6000);
          void queryClient.invalidateQueries({ queryKey: ['daily-flow'] });
          void queryClient.invalidateQueries({ queryKey: ['expenses'] });
          return nowIst;
        }
        return curr;
      });
    };

    const timer = window.setInterval(() => advanceIfNewIstDay(), 10_000);
    const onRollover = (p?: { newDate?: string }) => advanceIfNewIstDay(p?.newDate);
    socket?.on('day:rollover', onRollover);
    return () => {
      window.clearInterval(timer);
      socket?.off('day:rollover', onRollover);
    };
  }, [socket, queryClient]);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['daily-flow', activeDate],
    queryFn: () => apiFetch<DailyFlowResponse>(`/api/finance/daily-flow?date=${activeDate}`),
  });

  const handleCloseToday = async () => {
    if (!window.confirm(`Close day ${formatDateDDMMMYYYY(activeDate)} and carry cash forward as tomorrow's opening balance?`)) {
      return;
    }
    setClosingNow(true);
    try {
      await apiFetch('/api/finance/daily-flow/close', {
        method: 'POST',
        body: JSON.stringify({ date: activeDate }),
      });
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      setNotice(`Day ${formatDateDDMMMYYYY(activeDate)} closed! Closing cash carried forward automatically.`);
      window.setTimeout(() => setNotice(''), 4000);
    } finally {
      setClosingNow(false);
    }
  };

  const handleSaveOpening = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(openingInput);
    if (!Number.isFinite(val)) return;
    await apiFetch('/api/finance/daily-flow/opening', {
      method: 'PUT',
      body: JSON.stringify({ date: activeDate, openingCash: val }),
    });
    setEditingOpening(false);
    await refetch();
  };

  const s = data?.summary;
  const formattedDate = formatDateDDMMMYYYY(activeDate);

  return (
    <div className="w-full space-y-5 text-slate-900">
      {/* Top Controls Bar */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-center gap-4 text-sm shadow-2xs">
        <label className="flex items-center gap-2 font-bold text-slate-700">
          <span>Select Date :</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-1.5 rounded border border-slate-300 font-bold text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setActiveDate(date);
            void refetch();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          Show Flow
        </button>
        <button
          type="button"
          disabled={closingNow}
          onClick={() => void handleCloseToday()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
        >
          {closingNow ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          {data?.isClosed ? 'Update Closing' : 'Closing Today'}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
        >
          <Printer className="w-4 h-4" /> Print
        </button>
        <button
          type="button"
          onClick={() => {
            setOpeningInput(String(s?.openingCash ?? 0));
            setEditingOpening((v) => !v);
          }}
          className="text-blue-700 font-bold hover:underline cursor-pointer"
        >
          Set Opening Balance
        </button>
      </div>

      {editingOpening && (
        <form
          onSubmit={handleSaveOpening}
          className="no-print bg-amber-50 border border-amber-300 rounded-xl p-3 flex flex-wrap items-center justify-center gap-3 text-sm"
        >
          <span className="font-bold text-amber-950">Opening Balance for {formattedDate} (₹):</span>
          <input
            type="number"
            step="0.01"
            value={openingInput}
            onChange={(e) => setOpeningInput(e.target.value)}
            className="w-36 px-3 py-1.5 border border-amber-400 rounded bg-white font-bold"
          />
          <button
            type="submit"
            className="px-4 py-1.5 rounded bg-emerald-700 text-white font-bold cursor-pointer"
          >
            Save Opening
          </button>
        </form>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold text-sm flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5" />
          <span>{notice}</span>
        </div>
      )}

      {/* 1. Edited OTA Invoice List */}
      <div className="rounded-lg border border-amber-300 overflow-hidden bg-white shadow-2xs">
        <div className="bg-[#dfb179] text-white px-4 py-2 flex items-center justify-between text-base font-bold">
          <span>Edited OTA Invoice List</span>
          <span className="text-red-700 font-extrabold">{formattedDate}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#d6a366] text-white">
              <tr>
                <th className="p-2.5 text-left">Invoice No</th>
                <th className="p-2.5 text-left">Room No</th>
                <th className="p-2.5 text-left">Customer Name</th>
                <th className="p-2.5 text-left">Edited By / Time</th>
                <th className="p-2.5 text-right">Previous Amount</th>
                <th className="p-2.5 text-right">Updated Amount</th>
                <th className="p-2.5 text-right">Difference</th>
                <th className="p-2.5 text-right">GST</th>
              </tr>
            </thead>
            <tbody>
              {(data?.editedOtaInvoices ?? []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-3 text-slate-700 font-medium">
                    No Edited ota invoice for Specified Date
                  </td>
                </tr>
              ) : (
                data!.editedOtaInvoices.map((inv) => {
                  const diff = inv.deltaAmount ?? inv.updatedAmount - inv.previousAmount;
                  return (
                    <tr key={inv.id} className="border-t border-amber-200 font-semibold">
                      <td className="p-2.5 font-mono">{inv.invoiceNumber}</td>
                      <td className="p-2.5">{inv.roomNo}</td>
                      <td className="p-2.5">{inv.customerName}</td>
                      <td className="p-2.5 text-xs text-slate-700">
                        {inv.editedByName || 'Staff'}
                        {inv.time ? <span className="ml-1.5 text-slate-500">· {inv.time}</span> : null}
                      </td>
                      <td className="p-2.5 text-right text-slate-700 tabular-nums">
                        ₹{inv.previousAmount.toFixed(2)}
                      </td>
                      <td className="p-2.5 text-right font-extrabold text-slate-900 tabular-nums">
                        ₹{inv.updatedAmount.toFixed(2)}
                      </td>
                      <td
                        className={`p-2.5 text-right font-bold tabular-nums ${
                          diff > 0
                            ? 'text-emerald-700'
                            : diff < 0
                              ? 'text-rose-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {diff > 0 ? `+₹${diff.toFixed(2)}` : diff < 0 ? `-₹${Math.abs(diff).toFixed(2)}` : '₹0.00'}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">₹{inv.gst.toFixed(2)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Daily Flow List (Unpaid) — Yellow Highlight Rows */}
      <div className="rounded-lg border border-amber-300 overflow-hidden bg-white shadow-2xs">
        <div className="bg-[#dfb179] text-white px-4 py-2 flex items-center justify-between text-base font-bold">
          <span>Daily Flow List (Unpaid)</span>
          <span className="text-red-700 font-extrabold">{formattedDate}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#d6a366] text-white">
              <tr>
                <th className="p-2.5 text-left">Type</th>
                <th className="p-2.5 text-left">Time</th>
                <th className="p-2.5 text-left">Description</th>
                <th className="p-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(data?.unpaidItems ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-3 text-slate-700 font-medium">
                    No Unpaid Entries for Specified Date
                  </td>
                </tr>
              ) : (
                data!.unpaidItems.map((u) => (
                  <tr key={u.id} className="border-t border-yellow-300 bg-[#f6f18f] font-semibold">
                    <td className="p-2.5">{u.type}</td>
                    <td className="p-2.5 whitespace-nowrap">{u.time}</td>
                    <td className="p-2.5">{u.description}</td>
                    <td className="p-2.5 text-right font-extrabold">{u.amount.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Daily Flow List (Udhaar) */}
      <div className="rounded-lg border border-amber-300 overflow-hidden bg-white shadow-2xs">
        <div className="bg-[#dfb179] text-white px-4 py-2 flex items-center justify-between text-base font-bold">
          <span>Daily Flow List (Udhaar)</span>
          <span className="text-red-700 font-extrabold">{formattedDate}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#d6a366] text-white">
              <tr>
                <th className="p-2.5 text-left">Type</th>
                <th className="p-2.5 text-left">Time</th>
                <th className="p-2.5 text-left">Description</th>
                <th className="p-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(data?.udhaarItems ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-3 text-slate-700 font-medium">
                    No Udhaar Entries for Specified Date
                  </td>
                </tr>
              ) : (
                data!.udhaarItems.map((u) => (
                  <tr key={u.id} className="border-t border-amber-200 font-semibold">
                    <td className="p-2.5">{u.type}</td>
                    <td className="p-2.5 whitespace-nowrap">{u.time}</td>
                    <td className="p-2.5">{u.description}</td>
                    <td className="p-2.5 text-right font-extrabold">₹{u.amount.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Un Check In Bookings (Previous Day) */}
      <div className="rounded-lg border border-amber-300 overflow-hidden bg-white shadow-2xs">
        <div className="bg-[#dfb179] text-white px-4 py-2 text-base font-bold">
          Daily Flow List (Un Check In Bookings) for Date - {data ? formatDateDDMMMYYYY(data.prevDate) : ''}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#d6a366] text-white">
              <tr>
                <th className="p-2.5 text-left">Room No | Customer Name</th>
                <th className="p-2.5 text-right">Pay at Hotel</th>
                <th className="p-2.5 text-left">Description</th>
              </tr>
            </thead>
            <tbody>
              {(data?.unCheckInList ?? []).length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-3 text-slate-700 font-medium">
                    No Un Check In Booking for Specified Date
                  </td>
                </tr>
              ) : (
                data!.unCheckInList.map((u) => (
                  <tr key={u.id} className="border-t border-amber-200 font-semibold">
                    <td className="p-2.5">
                      {u.roomLabel} | {u.customerName}
                    </td>
                    <td className="p-2.5 text-right font-bold">₹{u.payAtHotel.toFixed(2)}</td>
                    <td className="p-2.5">{u.description}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Hall Party Not Settled */}
      <div className="rounded-lg border border-amber-300 overflow-hidden bg-white shadow-2xs">
        <div className="bg-[#dfb179] text-white px-4 py-2 flex items-center justify-between text-base font-bold">
          <span>Daily Flow List (Hall Party Not Settled)</span>
          <span className="text-red-700 font-extrabold">
            Total unsettled parties till {formattedDate}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#d6a366] text-white">
              <tr>
                <th className="p-2.5 text-left">Type</th>
                <th className="p-2.5 text-left">Description</th>
                <th className="p-2.5 text-right">Min Guaranteed Bill Amount</th>
              </tr>
            </thead>
            <tbody>
              {(data?.hallUnsettledList ?? []).length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-3 text-slate-700 font-medium">
                    No unsettled hall parties till {formattedDate}
                  </td>
                </tr>
              ) : (
                data!.hallUnsettledList.map((h) => (
                  <tr key={h.id} className="border-t border-amber-200 font-semibold">
                    <td className="p-2.5">{h.type}</td>
                    <td className="p-2.5">{h.description}</td>
                    <td className="p-2.5 text-right font-extrabold">₹{h.minGuaranteedBill.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. MAIN TABLE: Daily Flow List (Big, Bold, Real-Time) */}
      <div className="rounded-lg border border-emerald-400 overflow-hidden bg-white shadow-sm">
        <div className="bg-[#4dc99e] text-white px-4 py-2.5 flex items-center justify-between text-lg font-extrabold">
          <span>Daily Flow List {data?.isClosed ? '(Closed)' : '(Live)'}</span>
          <span className="text-red-700 font-extrabold">{formattedDate}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead className="bg-[#45bd92] text-white font-bold">
              <tr>
                <th className="p-3 text-left">Type</th>
                <th className="p-3 text-left">Time</th>
                <th className="p-3 text-left">Description</th>
                <th className="p-3 text-right">Amount (Cash)</th>
                <th className="p-3 text-right">Amount (Online)</th>
                <th className="p-3 text-right">Amount (OTA)</th>
              </tr>
            </thead>
            <tbody>
              {/* Row 1: Opening Amount */}
              <tr className="border-t border-slate-200 bg-rose-50/40 font-extrabold text-base">
                <td colSpan={3} className="p-3 text-rose-900">
                  Opening Amount
                </td>
                <td className="p-3 text-right text-rose-900">
                  {(s?.openingCash ?? 0).toFixed(2)}
                </td>
                <td className="p-3 text-right" />
                <td className="p-3 text-right" />
              </tr>

              {/* Live Transactions */}
              {(data?.rows ?? []).map((r) => (
                <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50 font-medium">
                  <td className="p-3 font-semibold text-slate-800">{r.type}</td>
                  <td className="p-3 whitespace-nowrap text-slate-700">{r.time}</td>
                  <td className="p-3 text-slate-900 font-semibold">{r.description}</td>
                  <td className="p-3 text-right font-bold">
                    {r.cashAmount !== 0 ? r.cashAmount.toFixed(1) : '0.0'}
                  </td>
                  <td className="p-3 text-right font-semibold text-indigo-800">
                    {r.onlineLabel || ''}
                  </td>
                  <td className="p-3 text-right font-bold text-amber-800">
                    {r.otaAmount !== 0 ? r.otaAmount.toFixed(1) : '0.0'}
                  </td>
                </tr>
              ))}

              {(data?.rows ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="p-5 text-center text-slate-400 font-semibold">
                    No transactions recorded yet for {formattedDate}.
                  </td>
                </tr>
              )}

              {/* Totals Footer Rows — Big & Bold */}
              <tr className="border-t-2 border-slate-300 bg-blue-50/70 text-blue-700 font-extrabold text-base">
                <td colSpan={3} className="p-3">
                  Total Incoming Amount
                </td>
                <td className="p-3 text-right">{(s?.totalCashIncoming ?? 0).toFixed(2)}</td>
                <td className="p-3 text-right">{(s?.totalOnlineIncoming ?? 0).toFixed(2)}</td>
                <td className="p-3 text-right">{(s?.totalOtaIncoming ?? 0).toFixed(2)}</td>
              </tr>

              <tr className="border-t border-slate-200 bg-blue-50/40 text-blue-700 font-extrabold text-base">
                <td colSpan={2} className="p-3">
                  Opening Balance + Total Incoming Amount
                </td>
                <td className="p-3 text-right font-bold">
                  ({(s?.openingCash ?? 0).toFixed(2)} + {(s?.totalCashIncoming ?? 0).toFixed(2)})
                </td>
                <td className="p-3 text-right">{(s?.openingPlusCash ?? 0).toFixed(2)}</td>
                <td colSpan={2} />
              </tr>

              <tr className="border-t border-slate-200 bg-slate-50 text-blue-700 font-extrabold text-base">
                <td colSpan={3} className="p-3">
                  Daily Expense
                </td>
                <td className="p-3 text-right">-{(s?.totalExpense ?? 0).toFixed(2)}</td>
                <td colSpan={2} />
              </tr>

              <tr className="border-t-2 border-emerald-500 bg-emerald-50 text-green-700 font-extrabold text-xl">
                <td colSpan={3} className="p-4">
                  Total at Counter
                </td>
                <td className="p-4 text-right">Rs {(s?.totalAtCounter ?? 0).toFixed(2)}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-slate-500 text-center">
        Auto-closing runs automatically every day at <strong>00:00 AM IST</strong> — previous day&apos;s{' '}
        <strong>Total at Counter</strong> becomes the new day&apos;s <strong>Opening Amount</strong>.
      </p>
    </div>
  );
}
