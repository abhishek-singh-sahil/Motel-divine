import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, Printer } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

export default function InvoicesPage() {
  const [invoiceType, setInvoiceType] = useState<'ROOM' | 'FOOD' | 'HALL' | 'MISC'>('ROOM');
  const [customerName, setCustomerName] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [subtotal, setSubtotal] = useState(0);
  const [gstPercent, setGstPercent] = useState(12);
  const [paidAmount, setPaidAmount] = useState(0);
  const [isUdhaar, setIsUdhaar] = useState(false);

  const { data: invData, refetch } = useQuery({
    queryKey: ['invoices'],
    queryFn: () =>
      apiFetch<{
        invoices: {
          id: string;
          invoiceNumber: string;
          invoiceType: string;
          customerName: string;
          customerGstin: string;
          grandTotal: number;
          paidAmount: number;
          isUnpaid: boolean;
          isUdhaar: boolean;
          issuedDate: string;
        }[];
      }>('/api/finance/invoices'),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/finance/invoices', {
      method: 'POST',
      body: JSON.stringify({
        invoiceType,
        customerName,
        customerGstin,
        subtotal,
        gstPercent,
        paidAmount,
        isUdhaar,
      }),
    });
    setCustomerName('');
    setSubtotal(0);
    setPaidAmount(0);
    await refetch();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-emerald-600" />
          Invoices, Invoice Only & Unpaid / Udhaar
        </h1>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
        >
          <Printer className="w-3.5 h-3.5" /> Print List
        </button>
      </div>

      <form
        onSubmit={handleCreate}
        className="no-print bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
      >
        <select
          value={invoiceType}
          onChange={(e) => setInvoiceType(e.target.value as 'ROOM' | 'FOOD' | 'HALL' | 'MISC')}
          className="px-2 py-1.5 border border-slate-300 rounded"
        >
          <option value="ROOM">Room Invoice</option>
          <option value="FOOD">Food Invoice</option>
          <option value="HALL">Hall Invoice</option>
          <option value="MISC">Misc Invoice</option>
        </select>
        <input
          required
          placeholder="Customer Name"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <input
          placeholder="GSTIN (optional)"
          value={customerGstin}
          onChange={(e) => setCustomerGstin(e.target.value)}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <input
          type="number"
          min={0}
          placeholder="Subtotal ₹"
          value={subtotal}
          onChange={(e) => setSubtotal(Number(e.target.value))}
          className="px-2 py-1.5 border border-slate-300 rounded"
        />
        <div className="flex gap-1 items-center">
          <input
            type="number"
            min={0}
            placeholder="Paid ₹"
            value={paidAmount}
            onChange={(e) => setPaidAmount(Number(e.target.value))}
            className="w-20 px-2 py-1.5 border border-slate-300 rounded"
          />
          <label className="inline-flex items-center gap-1 font-semibold">
            <input
              type="checkbox"
              checked={isUdhaar}
              onChange={(e) => setIsUdhaar(e.target.checked)}
            />
            Udhaar
          </label>
        </div>
        <button
          type="submit"
          className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
        >
          Create Invoice ({gstPercent}% GST)
        </button>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-2.5 text-left">Invoice No</th>
              <th className="p-2.5 text-left">Date</th>
              <th className="p-2.5 text-left">Type</th>
              <th className="p-2.5 text-left">Customer</th>
              <th className="p-2.5 text-left">GSTIN</th>
              <th className="p-2.5 text-right">Grand Total</th>
              <th className="p-2.5 text-right">Paid</th>
              <th className="p-2.5 text-left">Status</th>
            </tr>
          </thead>
          <tbody>
            {(invData?.invoices ?? []).map((inv) => (
              <tr key={inv.id} className="border-t border-slate-100">
                <td className="p-2.5 font-mono font-semibold">{inv.invoiceNumber}</td>
                <td className="p-2.5">{inv.issuedDate}</td>
                <td className="p-2.5">{inv.invoiceType}</td>
                <td className="p-2.5 font-semibold">{inv.customerName}</td>
                <td className="p-2.5">{inv.customerGstin || '-'}</td>
                <td className="p-2.5 text-right font-bold">₹{inv.grandTotal.toFixed(2)}</td>
                <td className="p-2.5 text-right text-emerald-700">₹{inv.paidAmount.toFixed(2)}</td>
                <td className="p-2.5">
                  {inv.isUdhaar ? (
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                      UDHAAR
                    </span>
                  ) : inv.isUnpaid ? (
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                      UNPAID
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                      PAID
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
