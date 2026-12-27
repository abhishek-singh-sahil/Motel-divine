import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Edit3, Loader2, Plus, Printer, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../services/apiClient';
import { formatDateDDMMMYYYY } from '../utils/dates';

function todayIstStr() {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

interface ExpenseRow {
  id: string;
  expenseDate: string;
  department: string;
  amount: number;
  description: string;
  createdAt: string;
}

export default function FinancePage() {
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [date, setDate] = useState(todayIstStr);
  const [activeDate, setActiveDate] = useState(todayIstStr);
  const lastIstRef = useRef(todayIstStr());

  // Auto-switch Daily Expense at 00:00 AM IST with zero page reload
  useEffect(() => {
    const advanceIfNewIstDay = (forcedNewDate?: string) => {
      const nowIst = forcedNewDate || todayIstStr();
      if (nowIst === lastIstRef.current) return;
      const prevIst = lastIstRef.current;
      lastIstRef.current = nowIst;
      setDate((curr) => (curr === prevIst ? nowIst : curr));
      setActiveDate((curr) => {
        if (curr === prevIst) {
          void queryClient.invalidateQueries({ queryKey: ['expenses'] });
          void queryClient.invalidateQueries({ queryKey: ['advance-money'] });
          void queryClient.invalidateQueries({ queryKey: ['daily-flow'] });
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

  const [showAddExp, setShowAddExp] = useState(false);
  const [expDept, setExpDept] = useState('HOTEL');
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const [advAmount, setAdvAmount] = useState('');
  const [advDesc, setAdvDesc] = useState('');
  const [savingAdv, setSavingAdv] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);

  const { data: expData, refetch: refetchExp } = useQuery({
    queryKey: ['expenses', activeDate],
    queryFn: () =>
      apiFetch<{
        expenses: ExpenseRow[];
        totalExpense: number;
        availableCashAtCounter: number;
      }>(`/api/finance/expenses?date=${activeDate}`),
  });

  const { data: advData, refetch: refetchAdv } = useQuery({
    queryKey: ['advance-money', activeDate],
    queryFn: () =>
      apiFetch<{ entries: { id: string; entryTime: string; amount: number; description: string }[] }>(
        `/api/finance/advance-money?date=${activeDate}`,
      ),
  });

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!amt || amt <= 0 || !expDesc.trim()) return;
    setSavingExp(true);
    try {
      await apiFetch('/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({
          expenseDate: activeDate,
          department: expDept,
          amount: amt,
          description: expDesc.trim(),
        }),
      });
      setExpAmount('');
      setExpDesc('');
      setShowAddExp(false);
      await refetchExp();
      void queryClient.invalidateQueries({ queryKey: ['daily-flow'] });
    } finally {
      setSavingExp(false);
    }
  };

  const saveEditExpense = async (id: string) => {
    const amt = Number(editAmount);
    if (!amt || amt <= 0 || !editDesc.trim()) return;
    await apiFetch(`/api/finance/expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ amount: amt, description: editDesc.trim() }),
    });
    setEditingId(null);
    await refetchExp();
    void queryClient.invalidateQueries({ queryKey: ['daily-flow'] });
  };

  const deleteExpense = async (id: string) => {
    if (!window.confirm('Delete this expense entry?')) return;
    await apiFetch(`/api/finance/expenses/${id}`, { method: 'DELETE' });
    await refetchExp();
    void queryClient.invalidateQueries({ queryKey: ['daily-flow'] });
  };

  const addAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(advAmount);
    if (!amt || amt <= 0 || !advDesc.trim()) return;
    setSavingAdv(true);
    try {
      await apiFetch('/api/finance/advance-money', {
        method: 'POST',
        body: JSON.stringify({
          entryDate: activeDate,
          entryTime: new Date().toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }).toUpperCase(),
          amount: amt,
          description: advDesc.trim(),
        }),
      });
      setAdvAmount('');
      setAdvDesc('');
      await Promise.all([refetchAdv(), refetchExp()]);
      void queryClient.invalidateQueries({ queryKey: ['daily-flow'] });
    } finally {
      setSavingAdv(false);
    }
  };

  const handleBillUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'general');
      const res = await apiFetch<{ url: string }>('/api/uploads', { method: 'POST', body: fd });
      setUploadedUrls((p) => [...p, res.url]);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const expenses = expData?.expenses ?? [];
  const totalExpense = expData?.totalExpense ?? 0;
  const availCash = expData?.availableCashAtCounter ?? 0;

  return (
    <div className="w-full space-y-5 text-slate-900">
      {/* Top Bar */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-center gap-4 text-sm shadow-2xs">
        <label className="flex items-center gap-2 font-bold text-slate-700">
          <span>Select Date :</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-1.5 rounded border border-slate-300 font-bold"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setActiveDate(date);
            void refetchExp();
            void refetchAdv();
          }}
          className="px-4 py-1.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold cursor-pointer"
        >
          Show Expenses
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-blue-700 hover:underline font-bold cursor-pointer"
        >
          <Printer className="w-4 h-4" /> Print
        </button>
      </div>

      {/* 3 File Uploads (Cloudinary) */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end justify-center gap-4 text-xs">
        {[1, 2, 3].map((idx) => (
          <label
            key={idx}
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span className="font-bold text-slate-700">File {idx}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              disabled={uploading}
              onChange={(e) => void handleBillUpload(e)}
              className="border border-slate-300 rounded px-2 py-1.5 bg-slate-50"
            />
          </label>
        ))}
        <span className="inline-flex items-center gap-1 px-3 py-2 rounded bg-slate-100 text-slate-700 font-semibold">
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          {uploading ? 'Uploading...' : `${uploadedUrls.length} Uploaded`}
        </span>
      </div>

      {/* Big Bold Summary Row (matching Image 1) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-lg sm:text-xl font-extrabold">
        <div className="text-blue-700">Total Expense: ₹ {totalExpense.toFixed(1)}</div>
        <div className="text-green-700">Available Cash at Counter: ₹ {availCash.toFixed(2)}</div>
        <div className="text-red-600">{formatDateDDMMMYYYY(activeDate)}</div>
      </div>

      {/* Green Daily Expense Table */}
      <div className="rounded-lg border border-green-700 overflow-hidden bg-white shadow-sm">
        <div className="bg-green-700 text-white px-4 py-2.5 flex items-center justify-between">
          <h1 className="text-xl font-bold">Daily Expense</h1>
          <button
            type="button"
            onClick={() => setShowAddExp((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-sm font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add new record
          </button>
        </div>

        {showAddExp && (
          <form
            onSubmit={addExpense}
            className="p-3 bg-green-50 border-b border-green-200 grid grid-cols-1 sm:grid-cols-5 gap-2 text-sm"
          >
            <select
              value={expDept}
              onChange={(e) => setExpDept(e.target.value)}
              className="px-3 py-2 border border-green-300 rounded bg-white font-semibold"
            >
              <option value="HOTEL">HOTEL</option>
              <option value="KITCHEN">KITCHEN</option>
              <option value="BAR">BAR</option>
            </select>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              placeholder="Amount ₹"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              className="px-3 py-2 border border-green-300 rounded bg-white font-bold"
            />
            <input
              required
              placeholder="Description (e.g. SCOOTY PETROL)"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              className="sm:col-span-2 px-3 py-2 border border-green-300 rounded bg-white font-semibold"
            />
            <button
              type="submit"
              disabled={savingExp}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-green-700 hover:bg-green-800 text-white font-bold cursor-pointer"
            >
              {savingExp && <Loader2 className="w-4 h-4 animate-spin" />}
              Save
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead className="bg-green-600 text-white font-bold">
              <tr>
                <th className="p-3 text-left w-40">Time</th>
                <th className="p-3 text-center w-44">Amount</th>
                <th className="p-3 text-center">Description</th>
                <th className="p-3 text-right w-24 no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => {
                const editing = editingId === e.id;
                const timeLabel = new Date(e.createdAt).toLocaleTimeString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                }).toUpperCase();
                return (
                  <tr key={e.id} className="border-t border-slate-200 hover:bg-slate-50 font-semibold">
                    <td className="p-3 text-slate-800">{timeLabel}</td>
                    <td className="p-3 text-center font-extrabold text-slate-900">
                      {editing ? (
                        <input
                          type="number"
                          value={editAmount}
                          onChange={(ev) => setEditAmount(ev.target.value)}
                          className="w-28 px-2 py-1 border border-slate-300 rounded text-center"
                        />
                      ) : (
                        e.amount
                      )}
                    </td>
                    <td className="p-3 text-center text-slate-900 uppercase">
                      {editing ? (
                        <input
                          value={editDesc}
                          onChange={(ev) => setEditDesc(ev.target.value)}
                          className="w-full px-2 py-1 border border-slate-300 rounded text-center"
                        />
                      ) : (
                        e.description
                      )}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap space-x-1 no-print">
                      {editing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void saveEditExpense(e.id)}
                            className="p-1.5 rounded bg-green-700 text-white cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1.5 rounded bg-slate-200 text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(e.id);
                              setEditAmount(String(e.amount));
                              setEditDesc(e.description);
                            }}
                            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteExpense(e.id)}
                            className="p-1.5 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {expenses.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-5 text-center text-slate-400">
                    No expenses recorded for {formatDateDDMMMYYYY(activeDate)}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="bg-green-700 text-white px-4 py-1.5 text-xs font-bold flex justify-end">
          Showing {expenses.length === 0 ? 0 : 1}-{expenses.length} of {expenses.length}
        </div>
      </div>

      {/* Advance Money (Feeds directly into Daily Flow!) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-base font-extrabold text-slate-800">
          Advance Money (Cash Received → Auto-added to Daily Flow)
        </h2>
        <form onSubmit={addAdvance} className="flex flex-wrap gap-2 text-sm">
          <input
            type="number"
            min="1"
            step="0.01"
            required
            placeholder="Amount ₹"
            value={advAmount}
            onChange={(e) => setAdvAmount(e.target.value)}
            className="w-36 px-3 py-2 border border-slate-300 rounded font-bold"
          />
          <input
            required
            placeholder="Description (e.g. HOUSE CASH)"
            value={advDesc}
            onChange={(e) => setAdvDesc(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-2 border border-slate-300 rounded font-semibold"
          />
          <button
            type="submit"
            disabled={savingAdv}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
          >
            {savingAdv && <Loader2 className="w-4 h-4 animate-spin" />}
            Add Cash
          </button>
        </form>
        <table className="w-full text-sm">
          <thead className="bg-slate-100 font-bold">
            <tr>
              <th className="p-2.5 text-left">Time</th>
              <th className="p-2.5 text-left">Description</th>
              <th className="p-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {(advData?.entries ?? []).map((e) => (
              <tr key={e.id} className="border-t border-slate-100 font-semibold">
                <td className="p-2.5">{e.entryTime}</td>
                <td className="p-2.5">{e.description}</td>
                <td className="p-2.5 text-right font-extrabold text-emerald-700">₹{e.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
