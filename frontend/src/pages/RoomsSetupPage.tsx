import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Hotel } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

export default function RoomsSetupPage() {
  const [roomNumber, setRoomNumber] = useState('');
  const [floorNo, setFloorNo] = useState(1);
  const [roomType, setRoomType] = useState('AC');
  const [categoryName, setCategoryName] = useState('A.C EXECUTIVE ROOM');
  const [baseRate, setBaseRate] = useState(2000);

  const { data, refetch } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () =>
      apiFetch<{
        rooms: {
          id: string;
          roomNumber: string;
          floorNo: number;
          roomType: string;
          categoryName: string;
          baseRate: number;
          status: string;
          onlineStatus: string;
        }[];
      }>('/api/admin/rooms'),
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/rooms', {
      method: 'POST',
      body: JSON.stringify({ roomNumber, floorNo, roomType, categoryName, baseRate }),
    });
    setRoomNumber('');
    await refetch();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
        <Hotel className="w-5 h-5 text-amber-600" />
        Room Management
      </h1>

      <form
        onSubmit={handleAdd}
        className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
      >
        <input
          required
          placeholder="Room No"
          value={roomNumber}
          onChange={(e) => setRoomNumber(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <input
          type="number"
          placeholder="Floor"
          value={floorNo}
          onChange={(e) => setFloorNo(Number(e.target.value))}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <select
          value={roomType}
          onChange={(e) => setRoomType(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        >
          <option value="AC">AC</option>
          <option value="DLX">DLX</option>
          <option value="F">F (Family)</option>
          <option value="SEMIDLX">SEMIDLX</option>
        </select>
        <input
          value={categoryName}
          onChange={(e) => setCategoryName(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <input
          type="number"
          placeholder="Base Rate"
          value={baseRate}
          onChange={(e) => setBaseRate(Number(e.target.value))}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <button type="submit" className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold">
          Add Room
        </button>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-2 text-left">Room No</th>
              <th className="p-2 text-left">Floor</th>
              <th className="p-2 text-left">Type</th>
              <th className="p-2 text-left">Category</th>
              <th className="p-2 text-right">Base Rate</th>
              <th className="p-2 text-left">Status</th>
              <th className="p-2 text-left">Online</th>
            </tr>
          </thead>
          <tbody>
            {(data?.rooms ?? []).map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="p-2 font-bold">{r.roomNumber}</td>
                <td className="p-2">{r.floorNo}</td>
                <td className="p-2">{r.roomType}</td>
                <td className="p-2">{r.categoryName}</td>
                <td className="p-2 text-right">₹{r.baseRate}</td>
                <td className="p-2">{r.status}</td>
                <td className="p-2">{r.onlineStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
