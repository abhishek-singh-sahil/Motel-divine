import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Wine } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

const LIQUOR_HEADERS = [
  'PINT',
  'BRANDY',
  'WHISKY',
  'RUM',
  'VODKA',
  'BEER',
  'BREEZER',
  'TEQUILLA',
  'SCOTCH WHISKY',
];

export default function BarPage() {
  const [saleMode, setSaleMode] = useState<'TABLE' | 'ROOM' | 'RESTAURANT' | 'HALL_PARTY' | 'COMPLIMENTARY'>('TABLE');
  const [reference, setReference] = useState('TABLE 1');
  const [header, setHeader] = useState('WHISKY');
  const [brandName, setBrandName] = useState('');
  const [rate, setRate] = useState(0);
  const [storeStock, setStoreStock] = useState(10);

  const { data: brandsData, refetch: refetchBrands } = useQuery({
    queryKey: ['bar-brands'],
    queryFn: () =>
      apiFetch<{
        brands: {
          id: string;
          header: string;
          brandName: string;
          rate: number;
          storeStock: number;
          counterStock: number;
        }[];
      }>('/api/pos/bar/brands'),
  });

  const { data: ordersData, refetch: refetchOrders } = useQuery({
    queryKey: ['bar-orders'],
    queryFn: () =>
      apiFetch<{
        orders: {
          id: string;
          saleMode: string;
          reference: string;
          totalAmount: number;
          status: string;
          orderDate: string;
        }[];
      }>('/api/pos/bar/orders'),
  });

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/pos/bar/brands', {
      method: 'POST',
      body: JSON.stringify({ header, brandName, rate, storeStock, counterStock: 0 }),
    });
    setBrandName('');
    setRate(0);
    await refetchBrands();
  };

  const handleQuickSale = async (brand: { id: string; brandName: string; rate: number }) => {
    await apiFetch('/api/pos/bar/orders', {
      method: 'POST',
      body: JSON.stringify({
        saleMode,
        reference,
        items: [{ brandId: brand.id, name: brand.brandName, qty: 1, rate: brand.rate }],
      }),
    });
    await Promise.all([refetchBrands(), refetchOrders()]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Wine className="w-5 h-5 text-rose-700" />
          Bar POS & Liquor Stock
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(['TABLE', 'ROOM', 'RESTAURANT', 'HALL_PARTY', 'COMPLIMENTARY'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSaleMode(m)}
              className={`px-2.5 py-1 rounded font-semibold ${
                saleMode === m ? 'bg-rose-700 text-white' : 'bg-white border border-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Table / Room No"
            className="px-2.5 py-1 rounded border border-slate-300 bg-white w-32"
          />
        </div>
      </div>

      <form
        onSubmit={handleAddBrand}
        className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap gap-2 text-xs"
      >
        <select
          value={header}
          onChange={(e) => setHeader(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        >
          {LIQUOR_HEADERS.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <input
          required
          placeholder="Brand Name"
          value={brandName}
          onChange={(e) => setBrandName(e.target.value)}
          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
        />
        <input
          type="number"
          min={0}
          placeholder="Rate (₹)"
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          className="w-24 px-2 py-1.5 border border-slate-300 rounded"
        />
        <input
          type="number"
          min={0}
          placeholder="Store Stock"
          value={storeStock}
          onChange={(e) => setStoreStock(Number(e.target.value))}
          className="w-24 px-2 py-1.5 border border-slate-300 rounded"
        />
        <button type="submit" className="px-4 py-1.5 rounded bg-slate-900 text-white font-semibold">
          Add Brand
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2 text-left">Category</th>
                <th className="p-2 text-left">Brand</th>
                <th className="p-2 text-right">Rate</th>
                <th className="p-2 text-right">Store / Counter</th>
                <th className="p-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(brandsData?.brands ?? []).map((b) => (
                <tr key={b.id} className="border-t border-slate-100">
                  <td className="p-2 font-semibold">{b.header}</td>
                  <td className="p-2">{b.brandName}</td>
                  <td className="p-2 text-right">₹{b.rate}</td>
                  <td className="p-2 text-right">
                    {b.storeStock} / <strong>{b.counterStock}</strong>
                  </td>
                  <td className="p-2 text-right space-x-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/pos/bar/brands/${b.id}/issue-stock`, {
                          method: 'POST',
                          body: JSON.stringify({ quantity: 1 }),
                        });
                        await refetchBrands();
                      }}
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 font-semibold"
                    >
                      +1 Counter
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickSale(b)}
                      className="px-2 py-0.5 rounded bg-rose-700 text-white font-semibold"
                    >
                      Sell 1
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <div className="p-2.5 bg-slate-100 text-xs font-bold">Recent Bar Sales</div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="p-2 text-left">Date</th>
                <th className="p-2 text-left">Mode</th>
                <th className="p-2 text-left">Ref</th>
                <th className="p-2 text-right">Amount</th>
                <th className="p-2 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {(ordersData?.orders ?? []).map((o) => (
                <tr key={o.id} className="border-t border-slate-100">
                  <td className="p-2">{o.orderDate}</td>
                  <td className="p-2 font-semibold">{o.saleMode}</td>
                  <td className="p-2">{o.reference}</td>
                  <td className="p-2 text-right font-bold">₹{o.totalAmount}</td>
                  <td className="p-2">{o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
