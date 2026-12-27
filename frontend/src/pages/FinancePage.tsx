import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/apiClient';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function FinancePage() {
  const [date, setDate] = useState(todayStr);
  const [advAmount, setAdvAmount] = useState(0);
  const [advDesc, setAdvDesc] = useState('');
  const [expDept, setExpDept] = useState('HOTEL');
  const [expAmount, setExpAmount] = useState(0);
  const [expDesc, setExpDesc] = useState('');

  const { data: advData, refetch: refetchAdv } = useQuery({
    queryKey: ['advance-money', date],
    queryFn: () =>
      apiFetch<{ entries: { id: string; entryTime: string; amount: number; description: string }[] }>(
        `/api/finance/advance-money?date=${date}`,
      ),
  });

  const { data: expData, refetch: refetchExp } = useQuery({
    queryKey: ['expenses', date],
    queryFn: () =>
      apiFetch<{
        expenses: { id: string; department: string; amount: number; description: string }[];
      }>(`/api/finance/expenses?date=${date}`),
  });

  const addAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/finance/advance-money', {
      method: 'POST',
      body: JSON.stringify({
        entryDate: date,
        entryTime: new Date().toLocaleTimeString(),
        amount: advAmount,
        description: advDesc,
      }),
    });
    setAdvAmount(0);
    setAdvDesc('');
    await refetchAdv();
  };

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/finance/expenses', {
      method: 'POST',
      body: JSON.stringify({
        expenseDate: date,
        department: expDept,
        amount: expAmount,
        description: expDesc,
      }),
    });
    setExpAmount(0);
    setExpDesc('');
    await refetchExp();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200">
        <h1 className="text-lg font-bold text-slate-800">Advance Money & Daily Expenses</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase text-slate-600">Advance Money</h2>
          <form onSubmit={addAdvance} className="flex gap-2 text-xs">
            <input
              type="number"
              min={1}
              required
              placeholder="Amount ₹"
              value={advAmount}
              onChange={(e) => setAdvAmount(Number(e.target.value))}
              className="w-28 px-2 py-1.5 border border-slate-300 rounded"
            />
            <input
              required
              placeholder="Description"
              value={advDesc}
              onChange={(e) => setAdvDesc(e.target.value)}
              className="flex-1 px-2 py-1.5 border border-slate-300 rounded"
            />
            <button type="submit" className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">
              Add
            </button>
          </form>
          <table className="w-full text-xs">
            <thead className="bg-slate-50">
              <tr>
                <th className="p-2 text-left">Time</th>
                <th className="p-2 text-left">Description</th>
                <th className="p-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(advData?.entries ?? []).map((e) => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="p-2">{e.entryTime}</td>
                  <td className="p-2">{e.description}</td>
                  <td className="p-2 text-right font-bold">₹{e.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase text-slate-600">Daily Expense</h2>
          <form onSubmit={addExpense} className="flex gap-2 text-xs">
            <select
              value={expDept}
              onChange={(e) => setExpDept(e.target.value)}
              className="px-2 py-1.5 border border-slate-300 rounded"
            >
              <option value="HOTEL">Hotel</option>
              <option value="KITCHEN">Kitchen</option>
              <option value="BAR">Bar</option>
            </select>
            <input
              type="number"
              min={1}
              required
              placeholder="Amount ₹"
              value={expAmount}
              onChange={(e) => setExpAmount(Number(e.target.value))}
              className="w-24 px-2 py-1.5 border border-slate-300 rounded"
            />
            <input
              required
              placeholder="Description"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              className="flex-1 px-2 py-1.5 border border-slate-300 rounded"
            />
            <button type="submit" className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold">
              Add
            </button>
          </form>
          <table className="w-full text-xs">
            <thead className="bg-slate-50">
              <tr>
                <th className="p-2 text-left">Dept</th>
                <th className="p-2 text-left">Description</th>
                <th className="p-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(expData?.expenses ?? []).map((e) => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="p-2 font-semibold">{e.department}</td>
                  <td className="p-2">{e.description}</td>
                  <td className="p-2 text-right font-bold text-rose-700">₹{e.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
