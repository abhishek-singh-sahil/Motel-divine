import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Code2,
  Copy,
  Globe,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { API_BASE_URL, apiFetch } from '../services/apiClient';

interface ResAvenueData {
  config: {
    enabled: boolean;
    hotelCode: string;
    hotelName: string;
    username: string;
    passwordConfigured: boolean;
    verifyInboundAuth: boolean;
    autoSyncInventory: boolean;
    ariPushUrl: string;
    ratePushUrl: string;
    outboundAuthHeaderConfigured: boolean;
    outboundUsername: string;
    outboundPasswordConfigured: boolean;
    lastSyncAt: string | null;
    lastSyncStatus: string;
    lastSyncError: string;
  };
  endpoints: { webhookEndpoint: string; legacyEndpoint: string };
  logs: {
    id: string;
    bookingRef: string;
    otaId: string;
    resStatus: string;
    channel: string;
    guestName: string;
    phone: string;
    roomType: string;
    roomTypeCode: string;
    ratePlanCode: string;
    numberOfUnits: number;
    checkIn: string;
    checkOut: string;
    amount: number;
    payableToHotel: number;
    payStatus: string;
    assignedRooms: string;
    syncStatus: string;
    errorMessage: string;
    rawXml: string;
    responseXml: string;
    bookingId: string | null;
    receivedAt: string;
  }[];
  syncLogs: {
    id: string;
    trigger: string;
    syncType: string;
    targetUrl: string;
    startDate: string;
    endDate: string;
    roomCategoryCode: string;
    availableUnits: number;
    requestXml: string;
    responseStatus: number | null;
    responseBody: string;
    status: string;
    errorMessage: string;
    createdAt: string;
  }[];
  ratePlans: {
    id: string;
    ratePlanCode: string;
    ratePlanName: string;
    mealPlan: 'EP' | 'CP' | 'MAP' | 'AP';
    isActive: boolean;
  }[];
  categories: {
    id: string;
    code: string;
    name: string;
    resavenueRoomTypeCode: string;
    resavenueRoomName: string;
    defaultRate: number;
  }[];
}

export default function ResAvenuePage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'INBOUND' | 'OUTBOUND' | 'SETTINGS' | 'RATE_PLANS'>('INBOUND');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [xmlModal, setXmlModal] = useState<{ title: string; content: string } | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Settings form state
  const [enabled, setEnabled] = useState(true);
  const [hotelCode, setHotelCode] = useState('');
  const [hotelName, setHotelName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [verifyInboundAuth, setVerifyInboundAuth] = useState(true);
  const [autoSyncInventory, setAutoSyncInventory] = useState(true);
  const [ariPushUrl, setAriPushUrl] = useState('');
  const [ratePushUrl, setRatePushUrl] = useState('');
  const [outboundUsername, setOutboundUsername] = useState('');
  const [outboundPassword, setOutboundPassword] = useState('');
  const [outboundAuthHeader, setOutboundAuthHeader] = useState('');

  // Rate Plan form
  const [rpCode, setRpCode] = useState('');
  const [rpName, setRpName] = useState('');
  const [rpMeal, setRpMeal] = useState<'EP' | 'CP' | 'MAP' | 'AP'>('EP');

  const { data, refetch } = useQuery({
    queryKey: ['resavenue-logs'],
    queryFn: () => apiFetch<ResAvenueData>('/api/channels/resavenue/logs'),
  });

  useEffect(() => {
    const c = data?.config;
    if (!c) return;
    setEnabled(c.enabled);
    setHotelCode(c.hotelCode || '');
    setHotelName(c.hotelName || '');
    setUsername(c.username || '');
    setVerifyInboundAuth(c.verifyInboundAuth);
    setAutoSyncInventory(c.autoSyncInventory);
    setAriPushUrl(c.ariPushUrl || '');
    setRatePushUrl(c.ratePushUrl || '');
    setOutboundUsername(c.outboundUsername || '');
  }, [data?.config]);

  const baseOrigin = API_BASE_URL || window.location.origin;
  const webhookUrl = `${baseOrigin}/api/channels/webhooks/resavenue`;
  const legacyUrl = `${baseOrigin}/webapi/bookings-update`;

  const flash = (type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
    window.setTimeout(() => setStatusMsg(null), 4000);
  };

  const copyText = async (label: string, text: string) => {
    await navigator.clipboard.writeText(text);
    flash('ok', `${label} copied to clipboard.`);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await apiFetch<{ status: string; synced: number; startDate: string; endDate: string }>(
        '/api/channels/resavenue/sync-now',
        { method: 'POST', body: JSON.stringify({ days: 14 }) },
      );
      await refetch();
      flash(
        'ok',
        res.status === 'QUEUED_NO_URL'
          ? `Availability XML generated for ${res.startDate} to ${res.endDate} (set Outbound ARI Push URL in Settings to send live).`
          : `Sync finished with status ${res.status} (${res.synced} category-day entries).`,
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleTestInbound = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; bookingRef: string }>(
        '/api/channels/resavenue/test-inbound',
        { method: 'POST', body: JSON.stringify({}) },
      );
      await refetch();
      flash(
        res.ok ? 'ok' : 'err',
        res.ok
          ? `Test ResAvenue booking ${res.bookingRef} ingested & room auto-assigned.`
          : 'Test booking could not be assigned — check Inbound Logs.',
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Test failed');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/channels/resavenue/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          hotelCode,
          hotelName,
          username,
          ...(password.trim() ? { password: password.trim() } : {}),
          verifyInboundAuth,
          autoSyncInventory,
          ariPushUrl,
          ratePushUrl,
          outboundUsername,
          ...(outboundPassword.trim() ? { outboundPassword: outboundPassword.trim() } : {}),
          ...(outboundAuthHeader.trim() ? { outboundAuthHeader: outboundAuthHeader.trim() } : {}),
        }),
      });
      setPassword('');
      setOutboundPassword('');
      setOutboundAuthHeader('');
      await refetch();
      flash('ok', 'ResAvenue settings saved.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleAddRatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/channels/resavenue/rate-plans', {
        method: 'POST',
        body: JSON.stringify({
          ratePlanCode: rpCode.trim(),
          ratePlanName: rpName.trim(),
          mealPlan: rpMeal,
        }),
      });
      setRpCode('');
      setRpName('');
      await refetch();
      flash('ok', 'Rate plan mapping added.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to add rate plan');
    }
  };

  const handleDeleteRatePlan = async (id: string) => {
    if (!window.confirm('Delete this rate plan mapping?')) return;
    await apiFetch(`/api/channels/resavenue/rate-plans/${id}`, { method: 'DELETE' });
    await refetch();
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Globe className="w-5 h-5 text-indigo-600" />
            ResAvenue OTA Channel Manager (2-Way Real-Time Sync)
          </h1>
          <p className="text-xs text-slate-500">
            Hotel Code: <strong>{data?.config.hotelCode || '—'}</strong> · Auto-Sync:{' '}
            <strong>{data?.config.autoSyncInventory ? 'ON' : 'OFF'}</strong> · Inbound Auth:{' '}
            <strong>
              {data?.config.verifyInboundAuth
                ? data?.config.passwordConfigured
                  ? 'ENFORCED'
                  : 'PASSWORD NOT SET'
                : 'OFF'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncNow()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Sync All Rooms Now (14d)
          </button>
          <button
            type="button"
            onClick={() => void handleTestInbound()}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
          >
            Test Inbound XML Push
          </button>
        </div>
      </div>

      {/* Live Endpoint URLs to share with ResAvenue Support */}
      <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3.5 text-xs space-y-2">
        <div className="font-bold text-indigo-900">
          Endpoint URLs to Send to ResAvenue Support (support@resavenue.com)
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          <div className="bg-white border border-indigo-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Primary Booking Push Webhook
              </div>
              <code className="font-mono text-[11px] break-all">{webhookUrl}</code>
            </div>
            <button
              type="button"
              onClick={() => void copyText('Primary Webhook URL', webhookUrl)}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-indigo-600 text-white font-semibold cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
          <div className="bg-white border border-indigo-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Legacy Compatible Path (Same Handler)
              </div>
              <code className="font-mono text-[11px] break-all">{legacyUrl}</code>
            </div>
            <button
              type="button"
              onClick={() => void copyText('Legacy Endpoint URL', legacyUrl)}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 text-white font-semibold cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 text-xs">
        {[
          { key: 'INBOUND', label: `Inbound Bookings (${data?.logs.length ?? 0})` },
          { key: 'OUTBOUND', label: `Outbound Sync Logs (${data?.syncLogs.length ?? 0})` },
          { key: 'SETTINGS', label: 'API Settings & Auth' },
          { key: 'RATE_PLANS', label: `Rate Plan Mapping (${data?.ratePlans.length ?? 0})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer ${
              tab === t.key
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'INBOUND' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2.5 text-left">Booking Ref / Action</th>
                <th className="p-2.5 text-left">Channel</th>
                <th className="p-2.5 text-left">Guest</th>
                <th className="p-2.5 text-left">Category / Code</th>
                <th className="p-2.5 text-left">Assigned Room(s)</th>
                <th className="p-2.5 text-left">Dates</th>
                <th className="p-2.5 text-right">Amount / Payable</th>
                <th className="p-2.5 text-left">Sync Status</th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data?.logs ?? []).map((log) => (
                <tr key={log.id} className="border-t border-slate-100">
                  <td className="p-2.5">
                    <div className="font-mono font-semibold">{log.bookingRef}</div>
                    <div className="text-[10px] text-slate-500">{log.resStatus}</div>
                  </td>
                  <td className="p-2.5 font-semibold text-indigo-700">{log.channel}</td>
                  <td className="p-2.5">
                    <div>{log.guestName}</div>
                    <div className="text-[10px] font-mono text-slate-500">{log.phone}</div>
                  </td>
                  <td className="p-2.5">
                    <div>{log.roomType}</div>
                    <div className="text-[10px] font-mono text-slate-500">
                      Code: {log.roomTypeCode || '—'} · Plan: {log.ratePlanCode || '—'} · ×{log.numberOfUnits}
                    </div>
                  </td>
                  <td className="p-2.5 font-bold">{log.assignedRooms || '—'}</td>
                  <td className="p-2.5 whitespace-nowrap">
                    {log.checkIn} → {log.checkOut}
                  </td>
                  <td className="p-2.5 text-right">
                    <div className="font-bold">₹{log.amount}</div>
                    {log.payableToHotel > 0 && (
                      <div className="text-[10px] text-emerald-700">Pay: ₹{log.payableToHotel}</div>
                    )}
                  </td>
                  <td className="p-2.5">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        log.syncStatus === 'SUCCESS' || log.syncStatus === 'DUPLICATE_IGNORED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {log.syncStatus}
                    </span>
                    {log.errorMessage && (
                      <div className="text-[10px] text-rose-600 mt-0.5 max-w-[180px]">{log.errorMessage}</div>
                    )}
                  </td>
                  <td className="p-2.5 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() =>
                        setXmlModal({
                          title: `XML — ${log.bookingRef}`,
                          content: `=== INBOUND REQUEST ===\n${log.rawXml}\n\n=== RESPONSE ===\n${log.responseXml}`,
                        })
                      }
                      className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer"
                      title="Inspect XML"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </button>
                    {log.bookingId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/folio/${log.bookingId}`)}
                        className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold cursor-pointer"
                      >
                        Folio
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {(data?.logs ?? []).length === 0 && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-400">
                    No ResAvenue inbound bookings logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'OUTBOUND' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2.5 text-left">Time</th>
                <th className="p-2.5 text-left">Trigger Event</th>
                <th className="p-2.5 text-left">Category</th>
                <th className="p-2.5 text-left">Date Range</th>
                <th className="p-2.5 text-right">Min Avail</th>
                <th className="p-2.5 text-left">Status</th>
                <th className="p-2.5 text-left">Note / Error</th>
                <th className="p-2.5 text-right">XML</th>
              </tr>
            </thead>
            <tbody>
              {(data?.syncLogs ?? []).map((s) => (
                <tr key={s.id} className="border-t border-slate-100">
                  <td className="p-2.5 whitespace-nowrap font-mono text-[11px]">
                    {new Date(s.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="p-2.5 font-semibold">{s.trigger}</td>
                  <td className="p-2.5 font-mono">{s.roomCategoryCode}</td>
                  <td className="p-2.5 whitespace-nowrap">
                    {s.startDate} → {s.endDate}
                  </td>
                  <td className="p-2.5 text-right font-bold">{s.availableUnits}</td>
                  <td className="p-2.5">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        s.status === 'SENT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.status === 'QUEUED_NO_URL'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {s.status}
                      {s.responseStatus ? ` (${s.responseStatus})` : ''}
                    </span>
                  </td>
                  <td className="p-2.5 text-[11px] text-slate-600 max-w-xs truncate">
                    {s.errorMessage || s.targetUrl || '—'}
                  </td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setXmlModal({
                          title: `Outbound Sync — ${s.trigger}`,
                          content: `=== OUTBOUND XML ===\n${s.requestXml}\n\n=== RESPONSE ===\n${s.responseBody || '(none)'}`,
                        })
                      }
                      className="p-1.5 rounded border border-slate-300 hover:bg-slate-100 cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {(data?.syncLogs ?? []).length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-400">
                    No outbound availability sync events yet. Create, update, book, or cancel any room to trigger live sync.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'SETTINGS' && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <span className="font-bold">ResAvenue Enabled</span>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <span className="font-bold">Verify Inbound XML Auth</span>
              <input
                type="checkbox"
                checked={verifyInboundAuth}
                onChange={(e) => setVerifyInboundAuth(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
              <span className="font-bold">Auto-Sync Availability</span>
              <input
                type="checkbox"
                checked={autoSyncInventory}
                onChange={(e) => setAutoSyncInventory(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold mb-1">Hotel Code</label>
              <input
                value={hotelCode}
                onChange={(e) => setHotelCode(e.target.value)}
                placeholder="e.g. 260"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Hotel Name</label>
              <input
                value={hotelName}
                onChange={(e) => setHotelName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Inbound XML Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="amitashg@hotmail.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">
                Inbound XML Password{' '}
                {data?.config.passwordConfigured && (
                  <span className="text-emerald-700">(Set)</span>
                )}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={data?.config.passwordConfigured ? 'Leave blank to keep' : 'Set password'}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="font-bold text-slate-800">
              Outbound Inventory &amp; Rate Push (PMS → ResAvenue)
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">
                  Outbound ARI / Availability Push URL
                </label>
                <input
                  value={ariPushUrl}
                  onChange={(e) => setAriPushUrl(e.target.value)}
                  placeholder="Paste ResAvenue OTA_HotelAvailNotifRQ endpoint URL..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Outbound Rate Push URL (Optional)</label>
                <input
                  value={ratePushUrl}
                  onChange={(e) => setRatePushUrl(e.target.value)}
                  placeholder="Optional separate rate push URL..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold mb-1">Outbound Username (Optional)</label>
                <input
                  value={outboundUsername}
                  onChange={(e) => setOutboundUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">
                  Outbound Password{' '}
                  {data?.config.outboundPasswordConfigured && (
                    <span className="text-emerald-700">(Set)</span>
                  )}
                </label>
                <input
                  type="password"
                  value={outboundPassword}
                  onChange={(e) => setOutboundPassword(e.target.value)}
                  placeholder="Leave blank to keep"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">
                  Authorization Header{' '}
                  {data?.config.outboundAuthHeaderConfigured && (
                    <span className="text-emerald-700">(Set)</span>
                  )}
                </label>
                <input
                  type="password"
                  value={outboundAuthHeader}
                  onChange={(e) => setOutboundAuthHeader(e.target.value)}
                  placeholder="Bearer ... or Basic ..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" /> Save ResAvenue Configuration
          </button>
        </form>
      )}

      {tab === 'RATE_PLANS' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="text-slate-600">
            Map ResAvenue <code>RatePlanCode</code> values (e.g. <code>1703</code> → EP Plan) to your
            PMS Meal Plan. Manage Room Category <code>RoomTypeCode</code> mappings (e.g.{' '}
            <code>822</code> → DLX) inside{' '}
            <button
              type="button"
              onClick={() => navigate('/rooms-setup')}
              className="text-indigo-700 font-bold underline cursor-pointer"
            >
              Room Management
            </button>
            .
          </div>

          <form onSubmit={handleAddRatePlan} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              required
              placeholder="RatePlanCode (e.g. 1703)"
              value={rpCode}
              onChange={(e) => setRpCode(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded font-mono"
            />
            <input
              required
              placeholder="RatePlanName (e.g. EP Plan)"
              value={rpName}
              onChange={(e) => setRpName(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded"
            />
            <select
              value={rpMeal}
              onChange={(e) => setRpMeal(e.target.value as 'EP' | 'CP' | 'MAP' | 'AP')}
              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            >
              <option value="EP">EP (Room Only)</option>
              <option value="CP">CP (Breakfast)</option>
              <option value="MAP">MAP (Breakfast + Dinner)</option>
              <option value="AP">AP (All Meals)</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-indigo-600 text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Rate Plan
            </button>
          </form>

          <table className="w-full">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2 text-left">ResAvenue RatePlanCode</th>
                <th className="p-2 text-left">Name</th>
                <th className="p-2 text-left">PMS Meal Plan</th>
                <th className="p-2 text-right">Delete</th>
              </tr>
            </thead>
            <tbody>
              {(data?.ratePlans ?? []).map((rp) => (
                <tr key={rp.id} className="border-t border-slate-100">
                  <td className="p-2 font-mono font-bold">{rp.ratePlanCode}</td>
                  <td className="p-2">{rp.ratePlanName}</td>
                  <td className="p-2 font-bold text-emerald-700">{rp.mealPlan}</td>
                  <td className="p-2 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDeleteRatePlan(rp.id)}
                      className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {xmlModal && (
        <div
          onClick={() => setXmlModal(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full overflow-hidden"
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">{xmlModal.title}</h3>
              <button
                type="button"
                onClick={() => setXmlModal(null)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#6f2c22] hover:bg-[#562119] text-white text-xs font-bold cursor-pointer"
              >
                <X className="w-4 h-4" /> Close
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono bg-slate-50 overflow-auto max-h-[70vh] whitespace-pre-wrap break-all">
              {xmlModal.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
