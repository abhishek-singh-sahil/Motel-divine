import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Shield } from 'lucide-react';
import { AutoWhatsAppSettingsCard } from '../components/AutoWhatsAppSettingsCard';
import { ReceptionScanSettingsCard } from '../components/ReceptionScanSettingsCard';
import { apiFetch } from '../services/apiClient';

export default function AdminPage() {
  const [newUserId, setNewUserId] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('RECEPTION');

  const { data: settingsData, refetch: refetchSettings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () =>
      apiFetch<{
        settings: {
          hotelName: string;
          otaUpdateEnabled: boolean;
          otpManageEnabled: boolean;
          otaInvoiceLock: boolean;
          inventoryNewApproach: boolean;
          smsGateway: string;
        };
      }>('/api/admin/settings'),
  });

  const { data: usersData, refetch: refetchUsers } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () =>
      apiFetch<{
        users: { id: string; userId: string; fullName: string; role: string; isActive: boolean }[];
      }>('/api/admin/users'),
  });

  const toggleSetting = async (field: string, value: boolean) => {
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ [field]: value }),
    });
    await refetchSettings();
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        userId: newUserId,
        fullName: newFullName,
        password: newPassword,
        role: newRole,
      }),
    });
    setNewUserId('');
    setNewFullName('');
    setNewPassword('');
    await refetchUsers();
  };

  const s = settingsData?.settings;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
        <Shield className="w-5 h-5 text-amber-600" />
        Administration, Feature Toggles & Staff Users
      </h1>

      <ReceptionScanSettingsCard />

      <AutoWhatsAppSettingsCard />

      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        {[
          { key: 'otaUpdateEnabled', label: 'OTA Update' },
          { key: 'otpManageEnabled', label: 'OTP Manage' },
          { key: 'otaInvoiceLock', label: 'OTA Invoice Lock' },
          { key: 'inventoryNewApproach', label: 'Inventory New Approach' },
        ].map((item) => {
          const val = Boolean(s?.[item.key as keyof typeof s]);
          return (
            <label
              key={item.key}
              className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 cursor-pointer"
            >
              <span className="font-semibold">{item.label}</span>
              <input
                type="checkbox"
                checked={val}
                onChange={(e) => void toggleSetting(item.key, e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
        <div className="font-bold uppercase text-slate-600">Admin & Staff User List</div>
        <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            required
            placeholder="User ID"
            value={newUserId}
            onChange={(e) => setNewUserId(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded"
          />
          <input
            required
            placeholder="Full Name"
            value={newFullName}
            onChange={(e) => setNewFullName(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded"
          />
          <input
            required
            type="password"
            placeholder="Password (min 6)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded"
          >
            {['ADMIN', 'MANAGER', 'RECEPTION', 'RESTAURANT', 'BAR', 'HOUSEKEEPING'].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button type="submit" className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold">
            Create User
          </button>
        </form>

        <table className="w-full">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-2 text-left">User ID</th>
              <th className="p-2 text-left">Full Name</th>
              <th className="p-2 text-left">Role</th>
              <th className="p-2 text-left">Status</th>
            </tr>
          </thead>
          <tbody>
            {(usersData?.users ?? []).map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="p-2 font-mono font-semibold">{u.userId}</td>
                <td className="p-2">{u.fullName}</td>
                <td className="p-2">{u.role}</td>
                <td className="p-2">{u.isActive ? 'Active' : 'Disabled'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
