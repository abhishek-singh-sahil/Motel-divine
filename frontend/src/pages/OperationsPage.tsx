import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../services/apiClient';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function OperationsPage() {
  const [taskDetail, setTaskDetail] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [telName, setTelName] = useState('');
  const [telPhone, setTelPhone] = useState('');

  const { data: tasksData, refetch: refetchTasks } = useQuery({
    queryKey: ['tasks'],
    queryFn: () =>
      apiFetch<{ pending: { id: string; taskDate: string; detail: string; status: string }[] }>(
        '/api/crm/tasks',
      ),
  });

  const { data: compData, refetch: refetchComp } = useQuery({
    queryKey: ['complaints'],
    queryFn: () =>
      apiFetch<{ items: { id: string; date: string; type: string; description: string; status: string }[] }>(
        '/api/crm/complaints',
      ),
  });

  const { data: telData, refetch: refetchTel } = useQuery({
    queryKey: ['tel-directory'],
    queryFn: () =>
      apiFetch<{ items: { id: string; name: string; phoneNumber: string }[] }>(
        '/api/crm/tel-directory',
      ),
  });

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/crm/tasks', {
      method: 'POST',
      body: JSON.stringify({ taskDate: todayStr(), detail: taskDetail }),
    });
    setTaskDetail('');
    await refetchTasks();
  };

  const addComp = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/crm/complaints', {
      method: 'POST',
      body: JSON.stringify({ description: compDesc }),
    });
    setCompDesc('');
    await refetchComp();
  };

  const addTel = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/crm/tel-directory', {
      method: 'POST',
      body: JSON.stringify({ name: telName, phoneNumber: telPhone }),
    });
    setTelName('');
    setTelPhone('');
    await refetchTel();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-800">
        Today&apos;s Tasks, Complaints & Telephone Directory
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="font-bold uppercase text-slate-600">Tasks / Remarks</div>
          <form onSubmit={addTask} className="flex gap-2">
            <input
              required
              placeholder="New task / remark..."
              value={taskDetail}
              onChange={(e) => setTaskDetail(e.target.value)}
              className="flex-1 px-2 py-1.5 border border-slate-300 rounded"
            />
            <button type="submit" className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold">
              Add
            </button>
          </form>
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {(tasksData?.pending ?? []).map((t) => (
              <div key={t.id} className="p-2 rounded bg-amber-50 border border-amber-200 flex justify-between gap-2">
                <div>
                  <div className="font-semibold">{t.detail}</div>
                  <div className="text-[10px] text-slate-500">{t.taskDate}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/crm/tasks/${t.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: 'Done' }),
                    });
                    await refetchTasks();
                  }}
                  className="px-2 py-0.5 rounded bg-emerald-600 text-white self-start"
                >
                  Done
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="font-bold uppercase text-slate-600">Complaints</div>
          <form onSubmit={addComp} className="flex gap-2">
            <input
              required
              placeholder="Complaint description..."
              value={compDesc}
              onChange={(e) => setCompDesc(e.target.value)}
              className="flex-1 px-2 py-1.5 border border-slate-300 rounded"
            />
            <button type="submit" className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold">
              Log
            </button>
          </form>
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {(compData?.items ?? []).map((c) => (
              <div key={c.id} className="p-2 rounded bg-slate-50 border border-slate-200">
                <div className="font-semibold">{c.description}</div>
                <div className="text-[10px] text-slate-500">{c.date} • {c.status}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="font-bold uppercase text-slate-600">Telephone Directory</div>
          <form onSubmit={addTel} className="flex gap-2">
            <input
              required
              placeholder="Name"
              value={telName}
              onChange={(e) => setTelName(e.target.value)}
              className="w-28 px-2 py-1.5 border border-slate-300 rounded"
            />
            <input
              required
              placeholder="Phone"
              value={telPhone}
              onChange={(e) => setTelPhone(e.target.value)}
              className="flex-1 px-2 py-1.5 border border-slate-300 rounded"
            />
            <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">
              Add
            </button>
          </form>
          <div className="space-y-1 max-h-72 overflow-y-auto">
            {(telData?.items ?? []).map((t) => (
              <div key={t.id} className="flex justify-between p-1.5 border-b border-slate-100">
                <span className="font-semibold">{t.name}</span>
                <span className="font-mono">{t.phoneNumber}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
