import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Trash2, Utensils, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../services/apiClient';

const PARTNER_HOTELS = [
  'NA',
  'Dynasty',
  'Kanel View',
  'Hotel Highway 1',
  'Hotel Highway 2',
  'Grand Premdoot',
  'Hotel Krish Residency Civil Lines',
  'Zaina Hotel',
  'Premansh',
  'Prem Bar',
  'Heavens Garden',
  'Dwarika',
  'Shree Niwas Guest House',
  'Blue Bird',
];

export default function RestaurantPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<'TABLES' | 'KITCHEN' | 'ONLINE'>('TABLES');
  const [selectedTableId, setSelectedTableId] = useState('');
  const [partnerHotel, setPartnerHotel] = useState('NA');
  const [customerName, setCustomerName] = useState('Walk-in Guest');
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState(0);
  const [itemQty, setItemQty] = useState(1);

  const [mealHeader, setMealHeader] = useState('Main Course');
  const [mealName, setMealName] = useState('');
  const [mealCost, setMealCost] = useState(0);
  const [mealSearch, setMealSearch] = useState('');
  const [mealCategoryFilter, setMealCategoryFilter] = useState('ALL');

  // Admin Kitchen Menu edit/delete state
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editHeader, setEditHeader] = useState('');
  const [editName, setEditName] = useState('');
  const [editCost, setEditCost] = useState('');
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [mealBusyId, setMealBusyId] = useState<string | null>(null);
  const [mealMsg, setMealMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data: tablesData, refetch: refetchTables } = useQuery({
    queryKey: ['restaurant-tables'],
    queryFn: () =>
      apiFetch<{
        tables: {
          id: string;
          name: string;
          orders: { id: string; totalAmount: number; status: string }[];
        }[];
      }>('/api/pos/restaurant/tables'),
  });

  const { data: mealsData, refetch: refetchMeals } = useQuery({
    queryKey: ['meals'],
    queryFn: () =>
      apiFetch<{ items: { id: string; header: string; name: string; cost: number; status: string }[] }>(
        '/api/pos/meals',
      ),
  });

  const { data: extData } = useQuery({
    queryKey: ['external-orders'],
    queryFn: () =>
      apiFetch<{
        orders: {
          id: string;
          platform: string;
          externalOrderId: string;
          customerName: string;
          itemsSummary: string;
          billValue: number;
          status: string;
        }[];
      }>('/api/pos/external-orders'),
  });

  const handleAddKot = async (e: React.FormEvent) => {
    e.preventDefault();
    const tid = selectedTableId || tablesData?.tables[0]?.id;
    if (!tid || !itemName) return;
    await apiFetch('/api/pos/restaurant/orders', {
      method: 'POST',
      body: JSON.stringify({
        tableId: tid,
        partnerHotel,
        customerName,
        items: [{ name: itemName, qty: itemQty, price: itemPrice }],
        status: 'KOT_SENT',
      }),
    });
    setItemName('');
    setItemPrice(0);
    await refetchTables();
  };

  const handleAddMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setMealMsg(null);
    try {
      await apiFetch('/api/pos/meals', {
        method: 'POST',
        body: JSON.stringify({ header: mealHeader, name: mealName, cost: mealCost }),
      });
      setMealName('');
      setMealCost(0);
      setMealMsg({ type: 'ok', text: 'Menu item added.' });
      await refetchMeals();
      void queryClient.invalidateQueries({ queryKey: ['meals'] });
    } catch (err) {
      setMealMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to add menu item.',
      });
    }
  };

  const startEditMeal = (m: {
    id: string;
    header: string;
    name: string;
    cost: number;
    status: string;
  }) => {
    setMealMsg(null);
    setEditingMealId(m.id);
    setEditHeader(m.header);
    setEditName(m.name);
    setEditCost(String(m.cost));
    setEditStatus(m.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
  };

  const cancelEditMeal = () => {
    setEditingMealId(null);
  };

  const handleSaveMeal = async (id: string) => {
    const trimmedHeader = editHeader.trim();
    const trimmedName = editName.trim();
    const parsedCost = Number(editCost);
    if (!trimmedHeader || !trimmedName || !Number.isFinite(parsedCost) || parsedCost < 0) {
      setMealMsg({ type: 'err', text: 'Enter a valid header, item name, and cost (₹).' });
      return;
    }
    setMealBusyId(id);
    setMealMsg(null);
    try {
      await apiFetch(`/api/pos/meals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          header: trimmedHeader,
          name: trimmedName,
          cost: parsedCost,
          status: editStatus,
        }),
      });
      setEditingMealId(null);
      setMealMsg({ type: 'ok', text: `Updated "${trimmedName}".` });
      await refetchMeals();
      void queryClient.invalidateQueries({ queryKey: ['meals'] });
    } catch (err) {
      setMealMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update menu item.',
      });
    } finally {
      setMealBusyId(null);
    }
  };

  const handleDeleteMeal = async (m: { id: string; name: string }) => {
    if (!window.confirm(`Delete "${m.name}" from the kitchen menu?`)) return;
    setMealBusyId(m.id);
    setMealMsg(null);
    try {
      await apiFetch(`/api/pos/meals/${m.id}`, { method: 'DELETE' });
      if (editingMealId === m.id) setEditingMealId(null);
      setMealMsg({ type: 'ok', text: `Deleted "${m.name}".` });
      await refetchMeals();
      void queryClient.invalidateQueries({ queryKey: ['meals'] });
    } catch (err) {
      setMealMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete menu item.',
      });
    } finally {
      setMealBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Utensils className="w-5 h-5 text-orange-600" />
          Restaurant POS, Kitchen & Online Orders
        </h1>
        <div className="flex gap-2 text-xs">
          {(['TABLES', 'KITCHEN', 'ONLINE'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                tab === t ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200'
              }`}
            >
              {t === 'TABLES' ? 'Tables & KOT' : t === 'KITCHEN' ? 'Kitchen Menu' : 'Zomato / Swiggy / DotPe'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'TABLES' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddKot}
            className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
          >
            <select
              value={selectedTableId || tablesData?.tables[0]?.id || ''}
              onChange={(e) => setSelectedTableId(e.target.value)}
              className="px-2 py-1.5 border border-slate-300 rounded"
            >
              {(tablesData?.tables ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              value={partnerHotel}
              onChange={(e) => setPartnerHotel(e.target.value)}
              className="px-2 py-1.5 border border-slate-300 rounded"
            >
              {PARTNER_HOTELS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
            <input
              placeholder="Guest Name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="px-2 py-1.5 border border-slate-300 rounded"
            />
            <input
              required
              placeholder="Dish / KOT Item"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="px-2 py-1.5 border border-slate-300 rounded"
            />
            <div className="flex gap-1">
              <input
                type="number"
                min={1}
                value={itemQty}
                onChange={(e) => setItemQty(Number(e.target.value))}
                className="w-14 px-2 py-1.5 border border-slate-300 rounded"
              />
              <input
                type="number"
                min={0}
                placeholder="₹"
                value={itemPrice}
                onChange={(e) => setItemPrice(Number(e.target.value))}
                className="flex-1 px-2 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-orange-600 text-white font-semibold hover:bg-orange-700"
            >
              Add KOT
            </button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            {(tablesData?.tables ?? []).map((t) => {
              const activeOrder = t.orders[0];
              return (
                <div
                  key={t.id}
                  className={`rounded-xl border p-3 text-xs ${
                    activeOrder
                      ? 'bg-orange-50 border-orange-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="font-bold text-slate-900">{t.name}</div>
                  {activeOrder ? (
                    <div className="mt-2 space-y-1">
                      <div className="font-bold text-orange-700">
                        Running: ₹{activeOrder.totalAmount.toFixed(2)}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/pos/restaurant/orders/${activeOrder.id}/settle`, {
                            method: 'PATCH',
                            body: JSON.stringify({ unpaid: false }),
                          });
                          await refetchTables();
                        }}
                        className="w-full py-1 rounded bg-emerald-600 text-white font-semibold"
                      >
                        Settle Bill
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 text-slate-400">Available</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'KITCHEN' && (
        <div className="space-y-3">
          <form
            onSubmit={handleAddMeal}
            className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap gap-2 text-xs"
          >
            <input
              required
              placeholder="Category / Header"
              value={mealHeader}
              onChange={(e) => setMealHeader(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <input
              required
              placeholder="Item Name"
              value={mealName}
              onChange={(e) => setMealName(e.target.value)}
              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <input
              type="number"
              min={0}
              placeholder="Cost"
              value={mealCost}
              onChange={(e) => setMealCost(Number(e.target.value))}
              className="w-28 px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-slate-900 text-white font-semibold"
            >
              Add Menu Item
            </button>
          </form>

          {mealMsg && (
            <div
              className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
                mealMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {mealMsg.text}
            </div>
          )}

          {/* Fast Search & Category Filter for large kitchen menu */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              placeholder="Search dish name or category..."
              value={mealSearch}
              onChange={(e) => setMealSearch(e.target.value)}
              className="flex-1 min-w-[180px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
            />
            <select
              value={mealCategoryFilter}
              onChange={(e) => setMealCategoryFilter(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
            >
              <option value="ALL">All Categories ({mealsData?.items.length ?? 0})</option>
              {Array.from(new Set((mealsData?.items ?? []).map((x) => x.header)))
                .sort()
                .map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 text-left">Header</th>
                  <th className="p-2 text-left">Item</th>
                  <th className="p-2 text-right">Cost (₹)</th>
                  <th className="p-2 text-left">Status</th>
                  {isAdmin && <th className="p-2 text-right w-36">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {(mealsData?.items ?? [])
                  .filter((m) => {
                    if (mealCategoryFilter !== 'ALL' && m.header !== mealCategoryFilter) return false;
                    const q = mealSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      m.name.toLowerCase().includes(q) || m.header.toLowerCase().includes(q)
                    );
                  })
                  .map((m) => {
                  const isEditing = isAdmin && editingMealId === m.id;
                  const isBusy = mealBusyId === m.id;
                  return (
                    <tr key={m.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                      <td className="p-2 font-semibold">
                        {isEditing ? (
                          <input
                            value={editHeader}
                            onChange={(e) => setEditHeader(e.target.value)}
                            className="w-full min-w-[120px] px-2 py-1 border border-orange-400 rounded bg-white font-normal"
                          />
                        ) : (
                          m.header
                        )}
                      </td>
                      <td className="p-2">
                        {isEditing ? (
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full min-w-[180px] px-2 py-1 border border-orange-400 rounded bg-white"
                          />
                        ) : (
                          m.name
                        )}
                      </td>
                      <td className="p-2 text-right">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={editCost}
                            onChange={(e) => setEditCost(e.target.value)}
                            className="w-24 ml-auto px-2 py-1 border border-orange-400 rounded bg-white text-right"
                          />
                        ) : (
                          `₹${m.cost}`
                        )}
                      </td>
                      <td className="p-2">
                        {isEditing ? (
                          <select
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(e.target.value === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE')
                            }
                            className="px-2 py-1 border border-orange-400 rounded bg-white"
                          >
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="INACTIVE">INACTIVE</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              m.status === 'INACTIVE'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {m.status}
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="p-2 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSaveMeal(m.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Save
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={cancelEditMeal}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => startEditMeal(m)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold hover:border-orange-400 hover:text-orange-700 disabled:opacity-60 cursor-pointer"
                                title="Edit menu item"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteMeal(m)}
                                className="inline-flex items-center p-1 rounded border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
                                title="Delete menu item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'ONLINE' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2 text-left">Platform</th>
                <th className="p-2 text-left">Order ID</th>
                <th className="p-2 text-left">Customer</th>
                <th className="p-2 text-left">Items</th>
                <th className="p-2 text-right">Bill Value</th>
                <th className="p-2 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {(extData?.orders ?? []).map((o) => (
                <tr key={o.id} className="border-t border-slate-100">
                  <td className="p-2 font-bold text-orange-600">{o.platform}</td>
                  <td className="p-2 font-mono">{o.externalOrderId}</td>
                  <td className="p-2">{o.customerName}</td>
                  <td className="p-2">{o.itemsSummary}</td>
                  <td className="p-2 text-right font-bold">₹{o.billValue}</td>
                  <td className="p-2">{o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
