import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { formatBalanceLabel } from '../hooks/useCustomerBalance';
import { apiFetch } from '../services/apiClient';
import { DATA_WELL_SEGMENTS, ID_TYPES } from '../types';

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [idType, setIdType] = useState('ADHAAR CARD');
  const [idNo, setIdNo] = useState('');
  const [address, setAddress] = useState('');
  const [editingBalId, setEditingBalId] = useState<string | null>(null);
  const [editingBalVal, setEditingBalVal] = useState('');

  const { data, refetch } = useQuery({
    queryKey: ['customers', search, segment],
    queryFn: () =>
      apiFetch<{
        customers: {
          id: string;
          fullName: string;
          mobileNumber: string;
          email: string;
          source: string;
          idType: string;
          idNo: string;
          address: string;
          previousBalance: number;
        }[];
      }>(
        `/api/crm/customers?search=${encodeURIComponent(search)}&segment=${encodeURIComponent(segment)}`,
      ),
  });

  const saveBalance = async (customerId: string) => {
    const val = Number(editingBalVal);
    if (!Number.isFinite(val)) return;
    await apiFetch(`/api/crm/customers/${customerId}/balance`, {
      method: 'PATCH',
      body: JSON.stringify({ previousBalance: val }),
    });
    setEditingBalId(null);
    await refetch();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/crm/customers', {
      method: 'POST',
      body: JSON.stringify({ fullName, mobileNumber, email, idType, idNo, address }),
    });
    setFullName('');
    setMobileNumber('');
    setEmail('');
    setIdNo('');
    setAddress('');
    await refetch();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Users className="w-5 h-5 text-blue-600" />
          Customer Directory & Data Well (19 Segments)
        </h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Segments</option>
            {DATA_WELL_SEGMENTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email..."
            className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
          />
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
      >
        <input
          required
          placeholder="Full Name *"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <input
          placeholder="Mobile No"
          value={mobileNumber}
          onChange={(e) => setMobileNumber(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <input
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <select
          value={idType}
          onChange={(e) => setIdType(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        >
          {ID_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input
          placeholder="ID No"
          value={idNo}
          onChange={(e) => setIdNo(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">
          Add Customer
        </button>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-2.5 text-left">Full Name</th>
              <th className="p-2.5 text-left">Mobile</th>
              <th className="p-2.5 text-left">Email</th>
              <th className="p-2.5 text-left">Source</th>
              <th className="p-2.5 text-left">ID Type / No</th>
              <th className="p-2.5 text-left">Balance (Adv + / Udhar -)</th>
              <th className="p-2.5 text-left">Address</th>
            </tr>
          </thead>
          <tbody>
            {(data?.customers ?? []).map((c) => {
              const bal = c.previousBalance || 0;
              return (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="p-2.5 font-semibold">{c.fullName}</td>
                  <td className="p-2.5 font-mono">{c.mobileNumber}</td>
                  <td className="p-2.5">{c.email}</td>
                  <td className="p-2.5">{c.source}</td>
                  <td className="p-2.5">
                    {c.idType}: {c.idNo || '-'}
                  </td>
                  <td className="p-2.5 whitespace-nowrap">
                    {editingBalId === c.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.01"
                          value={editingBalVal}
                          onChange={(e) => setEditingBalVal(e.target.value)}
                          placeholder="-500 or +500"
                          className="w-24 px-1.5 py-0.5 border border-slate-300 rounded text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void saveBalance(c.id)}
                          className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBalId(null)}
                          className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-bold ${
                            bal > 0
                              ? 'text-emerald-700'
                              : bal < 0
                                ? 'text-rose-600'
                                : 'text-slate-500'
                          }`}
                        >
                          {formatBalanceLabel(bal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBalId(c.id);
                            setEditingBalVal(String(bal));
                          }}
                          className="px-1.5 py-0.5 rounded border border-slate-300 text-[10px] font-semibold hover:bg-slate-100 cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="p-2.5">{c.address}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
