import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Edit3, Globe, Hotel, Layers, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface RoomCategory {
  id: string;
  code: string;
  name: string;
  resavenueRoomTypeCode: string;
  resavenueRoomName: string;
  defaultRate: number;
  maxOccupancy: number;
  description: string;
  isActive: boolean;
}

interface RoomRow {
  id: string;
  roomNumber: string;
  floorNo: number;
  roomType: string;
  categoryName: string;
  baseRate: number;
  status: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
  housekeepingStatus: string;
  onlineStatus: 'ONLINE' | 'OFFLINE';
}

export default function RoomsSetupPage() {
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Category form state
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catResCode, setCatResCode] = useState('');
  const [catResName, setCatResName] = useState('');
  const [catRate, setCatRate] = useState(2000);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatDraft, setEditCatDraft] = useState<Partial<RoomCategory>>({});

  // Room form state
  const [roomNumber, setRoomNumber] = useState('');
  const [floorNo, setFloorNo] = useState(1);
  const [selectedCatCode, setSelectedCatCode] = useState('');
  const [baseRate, setBaseRate] = useState(2000);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editRoomDraft, setEditRoomDraft] = useState<Partial<RoomRow>>({});

  const { data: catData, refetch: refetchCats } = useQuery({
    queryKey: ['admin-room-categories'],
    queryFn: async () => {
      const res = await apiFetch<{ categories: RoomCategory[] }>('/api/admin/room-categories');
      if (!selectedCatCode && res.categories.length > 0) {
        setSelectedCatCode(res.categories[0].code);
        setBaseRate(res.categories[0].defaultRate);
      }
      return res;
    },
  });

  const { data: roomsData, refetch: refetchRooms } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => apiFetch<{ rooms: RoomRow[] }>('/api/admin/rooms'),
  });

  const categories = catData?.categories ?? [];
  const rooms = roomsData?.rooms ?? [];

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3500);
  };

  // Category CRUD
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/room-categories', {
        method: 'POST',
        body: JSON.stringify({
          code: catCode.trim().toUpperCase(),
          name: catName.trim(),
          resavenueRoomTypeCode: catResCode.trim(),
          resavenueRoomName: catResName.trim(),
          defaultRate: Number(catRate) || 0,
        }),
      });
      setCatCode('');
      setCatName('');
      setCatResCode('');
      setCatResName('');
      await refetchCats();
      flash('ok', 'Room category added & ResAvenue sync queued.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to add category');
    }
  };

  const handleSaveCategory = async (id: string) => {
    try {
      await apiFetch(`/api/admin/room-categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(editCatDraft),
      });
      setEditingCatId(null);
      await refetchCats();
      flash('ok', 'Category updated & ResAvenue sync triggered.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to update category');
    }
  };

  const handleDeleteCategory = async (cat: RoomCategory) => {
    if (!window.confirm(`Delete room category ${cat.code} (${cat.name})?`)) return;
    try {
      await apiFetch(`/api/admin/room-categories/${cat.id}`, { method: 'DELETE' });
      await refetchCats();
      flash('ok', 'Category deleted.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to delete category');
    }
  };

  // Room CRUD
  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.code === selectedCatCode) ?? categories[0];
    if (!cat) {
      flash('err', 'Create at least one room category first.');
      return;
    }
    try {
      await apiFetch('/api/admin/rooms', {
        method: 'POST',
        body: JSON.stringify({
          roomNumber: roomNumber.trim(),
          floorNo: Number(floorNo) || 1,
          roomType: cat.code,
          categoryName: cat.name,
          baseRate: Number(baseRate) || cat.defaultRate,
        }),
      });
      setRoomNumber('');
      await refetchRooms();
      flash('ok', 'Room created & ResAvenue availability sync triggered.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to create room');
    }
  };

  const handleSaveRoom = async (id: string) => {
    try {
      const cat = categories.find((c) => c.code === editRoomDraft.roomType);
      await apiFetch(`/api/admin/rooms/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...editRoomDraft,
          ...(cat ? { categoryName: cat.name } : {}),
        }),
      });
      setEditingRoomId(null);
      await refetchRooms();
      flash('ok', 'Room updated & ResAvenue availability sync triggered.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to update room');
    }
  };

  const toggleOnline = async (room: RoomRow) => {
    const next = room.onlineStatus === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
    try {
      await apiFetch(`/api/admin/rooms/${room.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ onlineStatus: next }),
      });
      await refetchRooms();
      flash('ok', `Room ${room.roomNumber} marked ${next} — ResAvenue sync triggered.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleDeleteRoom = async (room: RoomRow) => {
    if (!window.confirm(`Delete or archive Room ${room.roomNumber}? It will be removed from ResAvenue availability.`)) {
      return;
    }
    try {
      const res = await apiFetch<{ archived?: boolean }>(`/api/admin/rooms/${room.id}`, {
        method: 'DELETE',
      });
      await refetchRooms();
      flash(
        'ok',
        res.archived
          ? `Room ${room.roomNumber} archived (has booking history) & removed from ResAvenue.`
          : `Room ${room.roomNumber} deleted & ResAvenue sync triggered.`,
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Hotel className="w-5 h-5 text-amber-600" />
          Room &amp; Category Management (DB-Driven + ResAvenue Sync)
        </h1>
        <span className="text-xs text-slate-500">
          Every create, edit, online/offline toggle, or delete auto-syncs ResAvenue availability.
        </span>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border text-xs font-semibold ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Section 1: DB Room Categories & ResAvenue RoomTypeCode Mapping */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            Room Categories &amp; ResAvenue RoomTypeCode Mapping ({categories.length})
          </h2>
        </div>

        <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
          <input
            required
            placeholder="Code (e.g. DLX)"
            value={catCode}
            onChange={(e) => setCatCode(e.target.value.toUpperCase())}
            className="px-2.5 py-1.5 border border-slate-300 rounded font-mono uppercase"
          />
          <input
            required
            placeholder="Category Name"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded"
          />
          <input
            placeholder="ResAvenue Code (e.g. 822)"
            value={catResCode}
            onChange={(e) => setCatResCode(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded font-mono"
          />
          <input
            placeholder="ResAvenue Name (e.g. Deluxe AC Room)"
            value={catResName}
            onChange={(e) => setCatResName(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded"
          />
          <input
            type="number"
            min={0}
            placeholder="Default Rate"
            value={catRate}
            onChange={(e) => setCatRate(Number(e.target.value))}
            className="px-2.5 py-1.5 border border-slate-300 rounded"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Category
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2 text-left">Code</th>
                <th className="p-2 text-left">Category Name</th>
                <th className="p-2 text-left">ResAvenue Code</th>
                <th className="p-2 text-left">ResAvenue Room Name</th>
                <th className="p-2 text-right">Default Rate</th>
                <th className="p-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => {
                const editing = editingCatId === cat.id;
                return (
                  <tr key={cat.id} className="border-t border-slate-100">
                    <td className="p-2 font-mono font-bold">{cat.code}</td>
                    <td className="p-2">
                      {editing ? (
                        <input
                          value={editCatDraft.name ?? cat.name}
                          onChange={(e) => setEditCatDraft((p) => ({ ...p, name: e.target.value }))}
                          className="px-2 py-1 border border-slate-300 rounded w-full"
                        />
                      ) : (
                        cat.name
                      )}
                    </td>
                    <td className="p-2 font-mono">
                      {editing ? (
                        <input
                          value={editCatDraft.resavenueRoomTypeCode ?? cat.resavenueRoomTypeCode}
                          onChange={(e) =>
                            setEditCatDraft((p) => ({ ...p, resavenueRoomTypeCode: e.target.value }))
                          }
                          className="px-2 py-1 border border-slate-300 rounded w-28"
                        />
                      ) : (
                        cat.resavenueRoomTypeCode || <span className="text-amber-600">Not mapped</span>
                      )}
                    </td>
                    <td className="p-2">
                      {editing ? (
                        <input
                          value={editCatDraft.resavenueRoomName ?? cat.resavenueRoomName}
                          onChange={(e) =>
                            setEditCatDraft((p) => ({ ...p, resavenueRoomName: e.target.value }))
                          }
                          className="px-2 py-1 border border-slate-300 rounded w-full"
                        />
                      ) : (
                        cat.resavenueRoomName || '-'
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {editing ? (
                        <input
                          type="number"
                          value={editCatDraft.defaultRate ?? cat.defaultRate}
                          onChange={(e) =>
                            setEditCatDraft((p) => ({ ...p, defaultRate: Number(e.target.value) }))
                          }
                          className="px-2 py-1 border border-slate-300 rounded w-24 text-right"
                        />
                      ) : (
                        `₹${cat.defaultRate}`
                      )}
                    </td>
                    <td className="p-2 text-right whitespace-nowrap space-x-1">
                      {editing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleSaveCategory(cat.id)}
                            className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                            title="Save"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="p-1.5 rounded bg-slate-200 text-slate-700 cursor-pointer"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setEditCatDraft({
                                name: cat.name,
                                resavenueRoomTypeCode: cat.resavenueRoomTypeCode,
                                resavenueRoomName: cat.resavenueRoomName,
                                defaultRate: cat.defaultRate,
                              });
                            }}
                            className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer"
                            title="Edit Category"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCategory(cat)}
                            className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete Category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Rooms CRUD */}
      <form
        onSubmit={handleAddRoom}
        className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
      >
        <input
          required
          placeholder="Room No (e.g. 501)"
          value={roomNumber}
          onChange={(e) => setRoomNumber(e.target.value)}
          className="px-2.5 py-1.5 border border-slate-300 rounded"
        />
        <input
          type="number"
          min={0}
          placeholder="Floor"
          value={floorNo}
          onChange={(e) => setFloorNo(Number(e.target.value))}
          className="px-2.5 py-1.5 border border-slate-300 rounded"
        />
        <select
          value={selectedCatCode}
          onChange={(e) => {
            setSelectedCatCode(e.target.value);
            const found = categories.find((c) => c.code === e.target.value);
            if (found) setBaseRate(found.defaultRate);
          }}
          className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
        >
          {categories.map((c) => (
            <option key={c.id} value={c.code}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={0}
          placeholder="Base Rate"
          value={baseRate}
          onChange={(e) => setBaseRate(Number(e.target.value))}
          className="px-2.5 py-1.5 border border-slate-300 rounded"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Room
        </button>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-2 text-left">Room No</th>
              <th className="p-2 text-left">Floor</th>
              <th className="p-2 text-left">Type / Category</th>
              <th className="p-2 text-right">Base Rate</th>
              <th className="p-2 text-left">Status</th>
              <th className="p-2 text-left">ResAvenue Online</th>
              <th className="p-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => {
              const editing = editingRoomId === r.id;
              return (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="p-2 font-bold">
                    {editing ? (
                      <input
                        value={editRoomDraft.roomNumber ?? r.roomNumber}
                        onChange={(e) =>
                          setEditRoomDraft((p) => ({ ...p, roomNumber: e.target.value }))
                        }
                        className="px-2 py-1 border border-slate-300 rounded w-20"
                      />
                    ) : (
                      r.roomNumber
                    )}
                  </td>
                  <td className="p-2">
                    {editing ? (
                      <input
                        type="number"
                        value={editRoomDraft.floorNo ?? r.floorNo}
                        onChange={(e) =>
                          setEditRoomDraft((p) => ({ ...p, floorNo: Number(e.target.value) }))
                        }
                        className="px-2 py-1 border border-slate-300 rounded w-16"
                      />
                    ) : (
                      r.floorNo
                    )}
                  </td>
                  <td className="p-2">
                    {editing ? (
                      <select
                        value={editRoomDraft.roomType ?? r.roomType}
                        onChange={(e) =>
                          setEditRoomDraft((p) => ({ ...p, roomType: e.target.value }))
                        }
                        className="px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>
                        <strong className="font-mono">{r.roomType}</strong> · {r.categoryName}
                      </span>
                    )}
                  </td>
                  <td className="p-2 text-right">
                    {editing ? (
                      <input
                        type="number"
                        value={editRoomDraft.baseRate ?? r.baseRate}
                        onChange={(e) =>
                          setEditRoomDraft((p) => ({ ...p, baseRate: Number(e.target.value) }))
                        }
                        className="px-2 py-1 border border-slate-300 rounded w-24 text-right"
                      />
                    ) : (
                      `₹${r.baseRate}`
                    )}
                  </td>
                  <td className="p-2">
                    {editing ? (
                      <select
                        value={editRoomDraft.status ?? r.status}
                        onChange={(e) =>
                          setEditRoomDraft((p) => ({
                            ...p,
                            status: e.target.value as RoomRow['status'],
                          }))
                        }
                        className="px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="MAINTENANCE">MAINTENANCE</option>
                        <option value="INACTIVE">INACTIVE</option>
                      </select>
                    ) : (
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          r.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'MAINTENANCE'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {r.status}
                      </span>
                    )}
                  </td>
                  <td className="p-2">
                    <button
                      type="button"
                      onClick={() => void toggleOnline(r)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        r.onlineStatus === 'ONLINE'
                          ? 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
                          : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                      }`}
                    >
                      <Globe className="w-3 h-3" />
                      {r.onlineStatus}
                    </button>
                  </td>
                  <td className="p-2 text-right whitespace-nowrap space-x-1">
                    {editing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleSaveRoom(r.id)}
                          className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRoomId(null)}
                          className="p-1.5 rounded bg-slate-200 text-slate-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoomId(r.id);
                            setEditRoomDraft({
                              roomNumber: r.roomNumber,
                              floorNo: r.floorNo,
                              roomType: r.roomType,
                              baseRate: r.baseRate,
                              status: r.status,
                            });
                          }}
                          className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer"
                          title="Edit Room"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRoom(r)}
                          className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete / Archive Room"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
