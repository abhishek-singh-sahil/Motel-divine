import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  PlusCircle,
  Save,
  Settings2,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface WaConfigData {
  enabled: boolean;
  slug: string;
  businessName: string;
  provider: 'META' | 'DOTPE';
  phoneNumberId: string;
  wabaId: string;
  businessPhone: string;
  defaultMessage: string;
  dotpeWabaNumber: string;
  dotpeApiKeyConfigured: boolean;
  dotpeApiKeyHint: string | null;
  dotpeUseTemplate: boolean;
  dotpeTemplateName: string;
  dotpeTemplateLanguage: string;
  dotpeTemplateHeaderParam: string;
  dotpeTemplateBodyParams: string[];
  metaAccessTokenConfigured: boolean;
  metaAccessTokenHint: string | null;
  metaAppSecretConfigured: boolean;
  metaAppSecretHint: string | null;
  webhookVerifyToken: string;
  autoReplyEnabled: boolean;
  greetingMessage: string;
  autoReplyImageUrl: string;
  autoReplyButtonText: string;
  autoReplyCustomUrl: string;
  spreadsheetId: string;
  sheetName: string;
}

export default function WhatsAppPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'leads' | 'settings'>('leads');
  const [phone, setPhone] = useState('');
  const [guestName, setGuestName] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [openMsgLogId, setOpenMsgLogId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState('');

  // Editable WhatsApp / DotPe / Meta Cloud API Settings
  const [provider, setProvider] = useState<'META' | 'DOTPE'>('DOTPE');
  const [enabled, setEnabled] = useState(true);
  const [slug, setSlug] = useState('motel-divine');
  const [businessPhone, setBusinessPhone] = useState('');
  const [defaultMessage, setDefaultMessage] = useState('');
  const [dotpeWabaNumber, setDotpeWabaNumber] = useState('');
  const [dotpeApiKey, setDotpeApiKey] = useState('');
  const [dotpeUseTemplate, setDotpeUseTemplate] = useState(false);
  const [dotpeTemplateName, setDotpeTemplateName] = useState('');
  const [dotpeTemplateLanguage, setDotpeTemplateLanguage] = useState('en');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [metaAccessToken, setMetaAccessToken] = useState('');
  const [metaAppSecret, setMetaAppSecret] = useState('');
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('hotmag_wa_verify_2026');
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [greetingMessage, setGreetingMessage] = useState('');
  const [autoReplyButtonText, setAutoReplyButtonText] = useState('View Offer');
  const [autoReplyImageUrl, setAutoReplyImageUrl] = useState('');
  const [autoReplyCustomUrl, setAutoReplyCustomUrl] = useState('');
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [sheetName, setSheetName] = useState('WhatsApp Leads');

  const { data: cfgData, refetch: refetchConfig } = useQuery({
    queryKey: ['wa-config'],
    queryFn: () =>
      apiFetch<{
        config: WaConfigData;
        publicWaUrl: string;
        qrDataUrl: string;
      }>('/api/channels/whatsapp/config'),
  });

  useEffect(() => {
    const c = cfgData?.config;
    if (!c) return;
    setProvider(c.provider === 'META' ? 'META' : 'DOTPE');
    setEnabled(Boolean(c.enabled));
    setSlug(c.slug || 'motel-divine');
    setBusinessPhone(c.businessPhone || '');
    setDefaultMessage(c.defaultMessage || '');
    setDotpeWabaNumber(c.dotpeWabaNumber || '');
    setDotpeUseTemplate(Boolean(c.dotpeUseTemplate));
    setDotpeTemplateName(c.dotpeTemplateName || '');
    setDotpeTemplateLanguage(c.dotpeTemplateLanguage || 'en');
    setPhoneNumberId(c.phoneNumberId || '');
    setWabaId(c.wabaId || '');
    setWebhookVerifyToken(c.webhookVerifyToken || 'hotmag_wa_verify_2026');
    setAutoReplyEnabled(Boolean(c.autoReplyEnabled));
    setGreetingMessage(c.greetingMessage || '');
    setAutoReplyButtonText(c.autoReplyButtonText || 'View Offer');
    setAutoReplyImageUrl(c.autoReplyImageUrl || '');
    setAutoReplyCustomUrl(c.autoReplyCustomUrl || '');
    setSpreadsheetId(c.spreadsheetId || '');
    setSheetName(c.sheetName || 'WhatsApp Leads');
  }, [cfgData?.config]);

  const { data: leadsData, refetch: refetchLeads } = useQuery({
    queryKey: ['wa-grouped-logs', search],
    queryFn: () =>
      apiFetch<{
        logs: {
          id: string;
          phone: string;
          name: string;
          source: string;
          lastMessage: string;
          messages: { text: string; timestamp: string }[];
          messageCount: number;
          hasUnreadMessage: boolean;
          couponCode: string;
          bookingId: string | null;
          bookedRoomName: string | null;
          bookingCheckedOut: boolean;
          checkInTime: string;
          lastMessageAt: string;
        }[];
      }>(`/api/channels/customer-logs?search=${encodeURIComponent(search)}`),
  });

  const origin = window.location.origin;
  const publicWaUrl = `${origin}/wa/${slug || 'motel-divine'}`;
  const metaWebhookUrl = `${origin}/api/channels/webhooks/whatsapp`;
  const dotpeWebhookUrl = `${origin}/api/channels/webhooks/dotpe`;

  const copyText = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleLogLead = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/channels/whatsapp/leads/simulate', {
      method: 'POST',
      body: JSON.stringify({ phone, guestName, message }),
    });
    setPhone('');
    setGuestName('');
    setMessage('');
    await refetchLeads();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/channels/whatsapp/config', {
      method: 'PUT',
      body: JSON.stringify({
        provider,
        enabled,
        slug,
        businessPhone,
        defaultMessage,
        dotpeWabaNumber,
        dotpeApiKey: dotpeApiKey.trim() || undefined,
        dotpeUseTemplate,
        dotpeTemplateName,
        dotpeTemplateLanguage,
        phoneNumberId,
        wabaId,
        metaAccessToken: metaAccessToken.trim() || undefined,
        metaAppSecret: metaAppSecret.trim() || undefined,
        webhookVerifyToken,
        autoReplyEnabled,
        greetingMessage,
        autoReplyButtonText,
        autoReplyImageUrl,
        autoReplyCustomUrl,
        spreadsheetId,
        sheetName,
      }),
    });
    setDotpeApiKey('');
    setMetaAccessToken('');
    setMetaAppSecret('');
    setSavedNotice('HotMag WhatsApp & DotPe settings saved!');
    window.setTimeout(() => setSavedNotice(''), 2500);
    await refetchConfig();
  };

  return (
    <div className="w-full space-y-4 bg-[#f7f3ec] -m-1 p-3 rounded-2xl border border-[#d4c0a5] text-[#302720]">
      {/* HotMag Header */}
      <div className="bg-[#49352a] text-[#f7f3ec] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <img
            src="/hotmag-logo.png"
            alt="HotMag"
            className="w-9 h-9 rounded-lg bg-[#f7f3ec] p-0.5 object-contain shrink-0"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <div>
            <h1 className="text-base font-bold flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#e8dcc8]" />
              WhatsApp Setup, DotPe &amp; Booking Logs (HotMag)
            </h1>
            <p className="text-[11px] text-[#e8dcc8]/90">
              Active Provider: <strong>{provider}</strong> • Public QR: <span className="font-mono">{publicWaUrl}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('leads')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
              activeTab === 'leads' ? 'bg-[#e8dcc8] text-[#34251e]' : 'bg-white/10 text-[#f7f3ec]'
            }`}
          >
            Leads ({leadsData?.logs.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
              activeTab === 'settings' ? 'bg-[#e8dcc8] text-[#34251e]' : 'bg-white/10 text-[#f7f3ec]'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" /> DotPe &amp; Cloud API Settings
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="p-2.5 rounded-xl bg-[#47785b]/15 border border-[#47785b] text-xs font-bold text-[#2f563f]">
          {savedNotice}
        </div>
      )}

      {activeTab === 'leads' ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form
              onSubmit={handleLogLead}
              className="lg:col-span-2 bg-white rounded-xl border border-[#d4c0a5] p-4 space-y-3 text-xs"
            >
              <div className="font-extrabold uppercase tracking-wider text-[#49352a]">
                Log Direct WhatsApp Booking / Enquiry
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  placeholder="Guest Name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
                />
                <input
                  required
                  placeholder="WhatsApp Mobile"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
                />
                <input
                  placeholder="Dates / Room Request"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#49352a] hover:bg-[#34251e] text-[#f7f3ec] font-bold cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Save WhatsApp Lead
              </button>
            </form>

            <div className="bg-white rounded-xl border border-[#d4c0a5] p-4 flex items-center gap-4 text-xs">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(publicWaUrl)}`}
                alt="WhatsApp QR"
                className="w-20 h-20 border border-[#d4c0a5] rounded-lg p-1 bg-[#f7f3ec]"
              />
              <div className="min-w-0 space-y-1">
                <div className="font-extrabold text-[#302720]">WhatsApp QR Check-In</div>
                <div className="text-[10px] font-mono text-[#958273] truncate">{publicWaUrl}</div>
                <a
                  href={publicWaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#49352a] hover:underline"
                >
                  Open Public Page <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#d4c0a5] overflow-hidden">
            <div className="p-3 bg-[#e8dcc8]/50 border-b border-[#d4c0a5] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#49352a]">
                WhatsApp Check-In Logs — Same-Day Grouped ({leadsData?.logs.length ?? 0})
              </div>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search phone, guest, message..."
                className="px-3 py-1.5 text-xs border border-[#d4c0a5] rounded-lg bg-white"
              />
            </div>
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#f7f3ec] text-[#6a5243] border-b border-[#d4c0a5] sticky top-0 z-10">
                  <tr>
                    <th className="p-2.5 text-left">Guest Name</th>
                    <th className="p-2.5 text-left">Messages (Dropdown)</th>
                    <th className="p-2.5 text-left">Phone</th>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-left">Time</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0e6d6]">
                  {(leadsData?.logs ?? []).map((log) => {
                    const dt = new Date(log.lastMessageAt || log.checkInTime);
                    const msgs = Array.isArray(log.messages) ? log.messages : [];
                    const latestMsg =
                      msgs.length > 0 ? msgs[msgs.length - 1].text : log.lastMessage || 'WhatsApp Check-in';
                    const isOpen = openMsgLogId === log.id;
                    return (
                      <tr key={log.id} className="hover:bg-[#f7f3ec]/60 align-top">
                        <td className="p-2.5 font-bold text-[#34251e]">
                          <div className="flex items-center gap-2">
                            {log.hasUnreadMessage && (
                              <span className="relative flex h-2.5 w-2.5 shrink-0">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                              </span>
                            )}
                            <div>
                              <div>{log.name}</div>
                              {log.couponCode && (
                                <div className="text-[10px] font-mono text-[#958273]">
                                  {log.couponCode}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="p-2.5 max-w-[280px]">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMsgLogId(isOpen ? null : log.id);
                              if (log.hasUnreadMessage) {
                                void apiFetch(`/api/channels/customer-logs/${log.id}/mark-read`, {
                                  method: 'POST',
                                }).then(() => refetchLeads());
                              }
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#d4c0a5] bg-white text-left text-xs text-[#34251e] hover:border-[#8c6e58] cursor-pointer"
                          >
                            <span className="truncate">{latestMsg}</span>
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#f7f3ec] text-[10px] font-bold text-[#6a5243]">
                              {msgs.length || 1} ▾
                            </span>
                          </button>
                          {isOpen && (
                            <div className="mt-1.5 rounded-lg border border-[#d4c0a5] bg-white shadow-lg p-2 space-y-1.5 max-h-48 overflow-y-auto">
                              {msgs.length === 0 ? (
                                <p className="text-xs text-[#6a5243]">Initial check-in message</p>
                              ) : (
                                msgs.map((m, idx) => (
                                  <div
                                    key={idx}
                                    className="text-xs border-b last:border-b-0 border-[#f0e6d6] pb-1 last:pb-0"
                                  >
                                    <p className="text-[#34251e] font-medium break-words">
                                      {idx + 1}. {m.text}
                                    </p>
                                    <p className="text-[10px] text-[#958273]">
                                      {new Date(m.timestamp).toLocaleString('en-IN')}
                                    </p>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 font-mono text-[#6a5243] whitespace-nowrap">{log.phone}</td>
                        <td className="p-2.5 text-[#6a5243] whitespace-nowrap">
                          {dt.toLocaleDateString('en-IN')}
                        </td>
                        <td className="p-2.5 text-[#6a5243] whitespace-nowrap">
                          {dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                log.bookingId
                                  ? navigate(`/folio/${log.bookingId}`)
                                  : navigate(
                                      `/book-room?source=WHATSAPP&name=${encodeURIComponent(log.name)}&phone=${encodeURIComponent(log.phone)}`,
                                    )
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#1B7B47] hover:bg-[#156339] text-white font-bold cursor-pointer"
                            >
                              {log.bookingId ? 'View' : 'Book Room'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/channels/customer-logs/${log.id}/reprint`, {
                                  method: 'POST',
                                });
                                setSavedNotice(`Reprint sent to HotMag Reception for ${log.name}!`);
                                window.setTimeout(() => setSavedNotice(''), 2500);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#34251e] hover:bg-[#49352a] text-white font-bold cursor-pointer"
                            >
                              Reprint
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
          {/* Webhook URLs (auto-sync with live domain) */}
          <div className="bg-white rounded-xl border border-[#d4c0a5] p-4 space-y-2.5">
            <div className="font-extrabold uppercase tracking-wider text-[#49352a]">
              Live Webhook URLs (auto-update with hosting domain)
            </div>
            {[
              { label: 'Meta WhatsApp Cloud Webhook', key: 'meta', url: metaWebhookUrl },
              { label: 'DotPe Incoming Webhook', key: 'dotpe', url: dotpeWebhookUrl },
              { label: 'Public WhatsApp QR Landing Page', key: 'wa', url: publicWaUrl },
            ].map((w) => (
              <div key={w.key} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-[#f7f3ec] border border-[#e8dcc8]">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-[#958273]">{w.label}</div>
                  <code className="text-[11px] font-mono text-[#302720] break-all">{w.url}</code>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(w.url, w.key)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] font-bold cursor-pointer"
                >
                  {copiedKey === w.key ? <Check className="w-3.5 h-3.5 text-[#47785b]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === w.key ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
          </div>

          {/* Core & Provider Switch */}
          <div className="bg-white rounded-xl border border-[#d4c0a5] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold mb-1">Provider</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'META' | 'DOTPE')}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-bold"
              >
                <option value="DOTPE">DotPe WhatsApp API</option>
                <option value="META">Meta Cloud API</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Business WhatsApp Number</label>
              <input
                value={businessPhone}
                onChange={(e) => setBusinessPhone(e.target.value)}
                placeholder="+917060111542"
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Public QR Slug</label>
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#49352a]"
              />
              Enable WhatsApp Capture
            </label>

            {provider === 'DOTPE' ? (
              <>
                <div>
                  <label className="block font-bold mb-1">DotPe WABA Number</label>
                  <input
                    value={dotpeWabaNumber}
                    onChange={(e) => setDotpeWabaNumber(e.target.value)}
                    placeholder="917060111542"
                    className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    DotPe API Key{' '}
                    {cfgData?.config.dotpeApiKeyConfigured && (
                      <span className="text-[#47785b]">({cfgData.config.dotpeApiKeyHint})</span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={dotpeApiKey}
                    onChange={(e) => setDotpeApiKey(e.target.value)}
                    placeholder={cfgData?.config.dotpeApiKeyConfigured ? 'Leave blank to keep saved' : 'Paste API key...'}
                    className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">DotPe Template Name</label>
                  <input
                    value={dotpeTemplateName}
                    onChange={(e) => setDotpeTemplateName(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-3 pt-5">
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dotpeUseTemplate}
                      onChange={(e) => setDotpeUseTemplate(e.target.checked)}
                      className="w-4 h-4 accent-[#49352a]"
                    />
                    Use Template
                  </label>
                  <input
                    value={dotpeTemplateLanguage}
                    onChange={(e) => setDotpeTemplateLanguage(e.target.value)}
                    placeholder="en"
                    className="w-16 px-2 py-1 border border-[#d4c0a5] bg-[#f7f3ec] rounded"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block font-bold mb-1">Meta Phone Number ID</label>
                  <input
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Meta WABA ID</label>
                  <input
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    Access Token{' '}
                    {cfgData?.config.metaAccessTokenConfigured && (
                      <span className="text-[#47785b]">({cfgData.config.metaAccessTokenHint})</span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={metaAccessToken}
                    onChange={(e) => setMetaAccessToken(e.target.value)}
                    placeholder="Leave blank to keep saved"
                    className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Webhook Verify Token</label>
                  <input
                    value={webhookVerifyToken}
                    onChange={(e) => setWebhookVerifyToken(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Default QR Message</label>
              <input
                value={defaultMessage}
                onChange={(e) => setDefaultMessage(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Google Sheets Spreadsheet ID</label>
              <input
                value={spreadsheetId}
                onChange={(e) => setSpreadsheetId(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Auto-Reply Greeting Message</label>
              <textarea
                rows={2}
                value={greetingMessage}
                onChange={(e) => setGreetingMessage(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Button Text</label>
              <input
                value={autoReplyButtonText}
                onChange={(e) => setAutoReplyButtonText(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={autoReplyEnabled}
                onChange={(e) => setAutoReplyEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#49352a]"
              />
              Auto-Reply Enabled
            </label>
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Sheet Tab Name</label>
              <input
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2 flex items-end justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#49352a] hover:bg-[#34251e] text-[#f7f3ec] font-bold shadow cursor-pointer"
              >
                <Save className="w-4 h-4" /> Save HotMag WhatsApp Settings
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
