import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Utensils } from 'lucide-react';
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
    await apiFetch('/api/pos/meals', {
      method: 'POST',
      body: JSON.stringify({ header: mealHeader, name: mealName, cost: mealCost }),
    });
    setMealName('');
    setMealCost(0);
    await refetchMeals();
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

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 text-left">Header</th>
                  <th className="p-2 text-left">Item</th>
                  <th className="p-2 text-right">Cost (₹)</th>
                  <th className="p-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {(mealsData?.items ?? []).map((m) => (
                  <tr key={m.id} className="border-t border-slate-100">
                    <td className="p-2 font-semibold">{m.header}</td>
                    <td className="p-2">{m.name}</td>
                    <td className="p-2 text-right">₹{m.cost}</td>
                    <td className="p-2">{m.status}</td>
                  </tr>
                ))}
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
