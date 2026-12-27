import { useEffect, useState } from 'react';
import { apiFetch } from '../services/apiClient';

export interface CustomerBalanceInfo {
  id: string;
  fullName: string;
  mobileNumber: string;
  email: string;
  company: string;
  address: string;
  previousBalance: number;
  udhaarDue: number;
  advanceCredit: number;
}

export function useCustomerBalance(phone: string) {
  const [customer, setCustomer] = useState<CustomerBalanceInfo | null>(null);
  const [loading, setLoading] = useState(false);

  const digits = phone.replace(/\D/g, '');

  useEffect(() => {
    if (digits.length < 7) {
      setCustomer(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ found: boolean; customer: CustomerBalanceInfo | null }>(
          `/api/crm/customers/by-phone?phone=${encodeURIComponent(digits)}`,
        );
        if (!cancelled) {
          setCustomer(res.found ? res.customer : null);
        }
      } catch {
        if (!cancelled) setCustomer(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [digits]);

  const balance = customer?.previousBalance ?? 0;

  return { customer, balance, found: Boolean(customer), loading };
}

export function formatBalanceLabel(balance: number): string {
  const abs = Math.abs(balance).toFixed(2);
  if (balance > 0) return `+₹${abs} (Advance)`;
  if (balance < 0) return `-₹${abs} (Udhar)`;
  return '₹0.00';
}
