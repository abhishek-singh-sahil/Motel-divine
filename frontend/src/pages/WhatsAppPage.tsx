import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { API_BASE_URL, apiFetch } from '../services/apiClient';

interface AutoReplyStep {
  delayValue: number;
  delayUnit: 'MINUTES' | 'HOURS';
  message: string;
  includeOfferLink?: boolean;
}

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
  autoReplySequence?: AutoReplyStep[];
  spreadsheetId: string;
  spreadsheetTitle?: string;
  spreadsheetUrl?: string;
  sheetName: string;
  webhookUrl?: string;
  dotpeWebhookUrl?: string;
  waMeUrl?: string;
  qrTargetUrl?: string;
  lastAutoReplyStatus?: string;
  lastAutoReplyError?: string;
  lastAutoReplyAt?: string | null;
}

interface CustomerLogRow {
  id: string;
  name: string;
  phone: string;
  logDate: string;
  lastMessage: string;
  messageCount: number;
  messages: { text: string; at: string; source?: string }[];
  hasUnreadMessage: boolean;
  bookingId?: string | null;
  bookedRoomName?: string | null;
  lastSeenAt: string;
  createdAt: string;
}

export default function WhatsAppPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [enabled, setEnabled] = useState(true);
  const [businessName, setBusinessName] = useState('Motel Divine International');
  const [slug, setSlug] = useState('motel-divine');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [defaultMessage, setDefaultMessage] = useState(
    'Hello, I visited Motel Divine International and would like to connect with you.',
  );
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [greetingMessage, setGreetingMessage] = useState(
    'Welcome to Motel Divine International, {name}! Date: {date}. Your coupon code is {coupon}.',
  );
  const [autoReplyImageUrl, setAutoReplyImageUrl] = useState('');
  const [uploadingGreetingImg, setUploadingGreetingImg] = useState(false);
  const [autoReplyButtonText, setAutoReplyButtonText] = useState('View Offer');
  const [autoReplySequence, setAutoReplySequence] = useState<AutoReplyStep[]>([]);
  const [provider, setProvider] = useState<'META' | 'DOTPE'>('DOTPE');
  const [dotpeWabaNumber, setDotpeWabaNumber] = useState('');
  const [dotpeApiKey, setDotpeApiKey] = useState('');
  const [dotpeUseTemplate, setDotpeUseTemplate] = useState(false);
  const [dotpeTemplateName, setDotpeTemplateName] = useState('');
  const [dotpeTemplateLanguage, setDotpeTemplateLanguage] = useState('en');
  const [dotpeTemplateHeaderParam, setDotpeTemplateHeaderParam] = useState('');
  const [dotpeTemplateBodyParams, setDotpeTemplateBodyParams] = useState<string[]>([]);
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('hotmag_wa_verify_2026');
  const [metaAppSecret, setMetaAppSecret] = useState('');
  const [metaAccessToken, setMetaAccessToken] = useState('');

  const [search, setSearch] = useState('');
  const [openMsgLogId, setOpenMsgLogId] = useState<string | null>(null);
  const [simName, setSimName] = useState('');
  const [simPhone, setSimPhone] = useState('');
  const [simMessage, setSimMessage] = useState('');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const cfgQuery = useQuery({
    queryKey: ['wa-config'],
    queryFn: () =>
      apiFetch<{ config: WaConfigData; publicWaUrl: string; waMeUrl: string; qrDataUrl: string }>(
        '/api/channels/whatsapp/config',
      ),
    refetchInterval: 20_000,
  });

  const statsQuery = useQuery({
    queryKey: ['wa-stats'],
    queryFn: () =>
      apiFetch<{ stats: { totalLeads: number; todayLeads: number } }>(
        '/api/channels/whatsapp/stats',
      ),
    refetchInterval: 15_000,
  });

  const logsQuery = useQuery({
    queryKey: ['wa-grouped-logs', search],
    queryFn: () =>
      apiFetch<{ logs: CustomerLogRow[] }>(
        `/api/channels/customer-logs${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`,
      ),
    refetchInterval: 15_000,
  });

  const dotpeTemplatesQuery = useQuery({
    queryKey: ['dotpe-templates'],
    queryFn: () =>
      apiFetch<{
        templates: {
          eventId: number | null;
          templateName: string;
          templateStatus: string;
          language: string;
          templateCategory: string;
          sampleText: string;
          components?: {
            header?: { format?: string; text?: string; variables?: string[] };
            body?: { text?: string; variables?: string[] };
            footer?: { text?: string };
            buttons?: { cta?: { text?: string; phone?: string; url?: string; type?: string }[] };
          };
        }[];
      }>('/api/channels/whatsapp/dotpe/templates'),
    enabled:
      provider === 'DOTPE' && Boolean(cfgQuery.data?.config?.dotpeApiKeyConfigured),
    retry: false,
  });

  const selectedDotpeTemplate = (dotpeTemplatesQuery.data?.templates ?? []).find(
    (t) => t.templateName === dotpeTemplateName,
  );
  const selectedBodyVars: string[] = (() => {
    const vars = selectedDotpeTemplate?.components?.body?.variables;
    if (Array.isArray(vars) && vars.length > 0) return vars;
    const bodyText = selectedDotpeTemplate?.components?.body?.text || '';
    return Array.from(bodyText.matchAll(/\{\{([^}]+)\}\}/g)).map((m) => m[1]);
  })();
  const selectedHasHeaderParam = Boolean(
    selectedDotpeTemplate?.components?.header &&
      ((selectedDotpeTemplate.components.header.variables?.length ?? 0) > 0 ||
        ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(
          String(selectedDotpeTemplate.components.header.format || '').toUpperCase(),
        )),
  );

  useEffect(() => {
    const c = cfgQuery.data?.config;
    if (!c) return;
    setEnabled(Boolean(c.enabled));
    setBusinessName(c.businessName || 'Motel Divine International');
    setSlug(c.slug || 'motel-divine');
    setWhatsappNumber(c.businessPhone || '');
    setDefaultMessage(c.defaultMessage || '');
    setAutoReplyEnabled(Boolean(c.autoReplyEnabled));
    setGreetingMessage(
      c.greetingMessage ||
        'Welcome to Motel Divine International, {name}! Date: {date}. Your coupon code is {coupon}.',
    );
    setAutoReplyImageUrl(c.autoReplyImageUrl || '');
    setAutoReplyButtonText(c.autoReplyButtonText || 'View Offer');
    setAutoReplySequence(Array.isArray(c.autoReplySequence) ? c.autoReplySequence : []);
    setProvider(c.provider === 'META' ? 'META' : 'DOTPE');
    setDotpeWabaNumber(c.dotpeWabaNumber || '');
    setDotpeUseTemplate(Boolean(c.dotpeUseTemplate));
    setDotpeTemplateName(c.dotpeTemplateName || '');
    setDotpeTemplateLanguage(c.dotpeTemplateLanguage || 'en');
    setDotpeTemplateHeaderParam(c.dotpeTemplateHeaderParam || '');
    setDotpeTemplateBodyParams(
      Array.isArray(c.dotpeTemplateBodyParams) ? c.dotpeTemplateBodyParams : [],
    );
    setPhoneNumberId(c.phoneNumberId || '');
    setWabaId(c.wabaId || '');
    setWebhookVerifyToken(c.webhookVerifyToken || 'hotmag_wa_verify_2026');
  }, [cfgQuery.data?.config]);

  const flash = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/channels/whatsapp/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          slug,
          businessName,
          businessPhone: whatsappNumber,
          defaultMessage,
          autoReplyEnabled,
          greetingMessage,
          autoReplyImageUrl: autoReplyImageUrl.trim(),
          autoReplyButtonText: autoReplyButtonText.trim() || 'View Offer',
          autoReplySequence: autoReplySequence.filter((s) => s.message.trim().length > 0),
          provider,
          dotpeWabaNumber: dotpeWabaNumber.trim(),
          ...(dotpeApiKey.trim() ? { dotpeApiKey: dotpeApiKey.trim() } : {}),
          dotpeUseTemplate,
          dotpeTemplateName: dotpeTemplateName.trim(),
          dotpeTemplateLanguage: dotpeTemplateLanguage.trim() || 'en',
          dotpeTemplateHeaderParam: dotpeTemplateHeaderParam.trim(),
          dotpeTemplateBodyParams,
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          ...(webhookVerifyToken.trim().length >= 8
            ? { webhookVerifyToken: webhookVerifyToken.trim() }
            : {}),
          ...(metaAppSecret.trim() ? { metaAppSecret: metaAppSecret.trim() } : {}),
          ...(metaAccessToken.trim() ? { metaAccessToken: metaAccessToken.trim() } : {}),
        }),
      });
      setDotpeApiKey('');
      setMetaAppSecret('');
      setMetaAccessToken('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wa-config'] }),
        queryClient.invalidateQueries({ queryKey: ['wa-stats'] }),
      ]);
      flash('success', 'WhatsApp QR & auto-reply settings saved.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Unable to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateQr = async () => {
    try {
      await apiFetch('/api/channels/whatsapp/qr/regenerate', { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['wa-config'] });
      flash('success', 'WhatsApp QR token regenerated.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Unable to regenerate QR');
    }
  };

  const handleSimulateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simName.trim() || !simPhone.trim()) return;
    try {
      await apiFetch('/api/channels/whatsapp/leads/simulate', {
        method: 'POST',
        body: JSON.stringify({
          guestName: simName.trim(),
          phone: simPhone.trim(),
          message: simMessage.trim() || defaultMessage,
        }),
      });
      setSimName('');
      setSimPhone('');
      setSimMessage('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wa-grouped-logs'] }),
        queryClient.invalidateQueries({ queryKey: ['wa-stats'] }),
      ]);
      flash('success', 'Simulated incoming WhatsApp lead!');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Simulation failed');
    }
  };

  const cfg = cfgQuery.data?.config;
  const stats = statsQuery.data?.stats;
  const liveOrigin = API_BASE_URL || window.location.origin;
  const activeWebhookUrl =
    provider === 'DOTPE'
      ? cfg?.dotpeWebhookUrl || `${liveOrigin}/api/channels/webhooks/dotpe`
      : cfg?.webhookUrl || `${liveOrigin}/api/channels/webhooks/whatsapp`;
  const qrTarget =
    cfg?.qrTargetUrl || cfgDataFallback(cfgDataUrl(cfgQuery.data), liveOrigin, slug);

  return (
    <div className="w-full space-y-6 bg-[#f7f3ec] -m-1 p-4 sm:p-5 rounded-2xl border border-[#d4c0a5] text-[#302720]">
      {/* Header matching HotMag WhatsAppManagementPage */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4C0A5] pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#34251E]">
            WhatsApp QR Lead Collection
          </h1>
          <p className="text-xs sm:text-sm text-[#7d6858] mt-1">
            Guests scan to open WhatsApp directly with a pre-filled message, and Cloud webhooks save leads live for Check-In &amp; printing.
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
            enabled
              ? 'bg-[#47785B]/15 text-[#2d573e] border-[#47785B]/40'
              : 'bg-amber-100 text-amber-900 border-amber-300'
          }`}
        >
          {enabled ? 'WhatsApp QR Active' : 'WhatsApp QR Disabled'}
        </span>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-sm font-semibold ${
            notice.type === 'success'
              ? 'border-[#47785B]/40 bg-[#47785B]/10 text-[#2d573e]'
              : 'border-[#B94A48]/40 bg-[#B94A48]/10 text-[#8f2f2d]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 3 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-[#D4C0A5] p-5 shadow-2xs">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-bold">
            Total WhatsApp Leads
          </p>
          <p className="text-3xl font-extrabold text-[#34251E] mt-2 tabular-nums">
            {stats?.totalLeads ?? '—'}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#D4C0A5] p-5 shadow-2xs">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-bold">
            Today&apos;s Leads
          </p>
          <p className="text-3xl font-extrabold text-[#47785B] mt-2 tabular-nums">
            {stats?.todayLeads ?? '—'}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#D4C0A5] p-5 shadow-2xs">
          <p className="text-xs text-[#958273] uppercase tracking-wider font-bold">
            Webhook Status
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                webhookVerifyToken.length >= 8
                  ? 'bg-[#47785B]/15 text-[#2d573e] border-[#47785B]/30'
                  : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}
            >
              {webhookVerifyToken.length >= 8 ? 'Verify Token Ready' : 'Token Missing'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                provider === 'DOTPE'
                  ? cfg?.dotpeApiKeyConfigured
                    ? 'bg-[#47785B]/15 text-[#2d573e] border-[#47785B]/30'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                  : cfg?.metaAppSecretConfigured
                    ? 'bg-[#47785B]/15 text-[#2d573e] border-[#47785B]/30'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}
            >
              {provider === 'DOTPE'
                ? cfg?.dotpeApiKeyConfigured
                  ? 'DotPe Key Saved'
                  : 'DotPe Key Not Set'
                : cfg?.metaAppSecretConfigured
                  ? 'App Secret Saved'
                  : 'App Secret Not Set'}
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Setup + Sticky QR Preview */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-xl border border-[#D4C0A5] p-5 sm:p-6 space-y-6 shadow-2xs"
          >
            {/* Step 1 Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DCC8] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#E8DCC8] text-[#34251E] flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#34251E]">
                    Step 1 · WhatsApp Number &amp; Message
                  </h2>
                  <p className="text-xs text-[#958273]">
                    Pre-filled chat opened when a guest scans your QR
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F7F3EC] border border-[#D4C0A5] text-xs font-bold text-[#34251E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="accent-[#49352A]"
                />
                Enable WhatsApp QR
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-[#34251E] mb-1">Business Display Name</label>
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#34251E] mb-1">
                  WhatsApp Number (with country code)
                </label>
                <input
                  placeholder="+919876543210"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#34251E]">
                Pre-filled Customer Message
              </label>
              <textarea
                rows={2}
                value={defaultMessage}
                onChange={(e) => setDefaultMessage(e.target.value)}
                className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
              />
            </div>

            {/* Automatic Greeting Message */}
            <div className="p-4 rounded-xl border border-[#D4C0A5] bg-[#F7F3EC] space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#34251E]">
                    Automatic WhatsApp Greeting Message
                  </h3>
                  <p className="text-xs text-[#7d6858] mt-0.5">
                    Sent automatically when a guest messages. Supports <code>{'{name}'}</code>,{' '}
                    <code>{'{date}'}</code>, <code>{'{coupon}'}</code>, and <code>{'{offer}'}</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGreetingMessage(
                      `*Welcome to Motel Divine International, {name}!*\n\nWe are delighted to have you with us on *{date}*.\n\n*Today's Privilege:* {offer}\n*Your Coupon Code:* *{coupon}*\n\nPlease show this message at reception or dining to redeem. Wishing you a wonderful stay!`,
                    )
                  }
                  className="px-3 py-1.5 rounded-lg border border-[#D4C0A5] bg-white hover:bg-[#E8DCC8]/60 text-xs font-bold text-[#34251E] cursor-pointer"
                >
                  Use Suggested Greeting
                </button>
              </div>

              {provider === 'DOTPE' && (
                <div className="p-3 rounded-lg border border-[#D4C0A5] bg-white space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#34251E]">DotPe Auto-Reply Mode</span>
                    <div className="inline-flex rounded-lg border border-[#D4C0A5] p-0.5 bg-[#F7F3EC]">
                      <button
                        type="button"
                        onClick={() => setDotpeUseTemplate(false)}
                        className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                          !dotpeUseTemplate
                            ? 'bg-[#34251E] text-white'
                            : 'text-[#6A5243] hover:text-[#34251E]'
                        }`}
                      >
                        Custom Message
                      </button>
                      <button
                        type="button"
                        onClick={() => setDotpeUseTemplate(true)}
                        className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                          dotpeUseTemplate
                            ? 'bg-[#1B7B47] text-white'
                            : 'text-[#6A5243] hover:text-[#34251E]'
                        }`}
                      >
                        Approved DotPe Template
                      </button>
                    </div>
                  </div>
                  {dotpeUseTemplate && (
                    <div className="space-y-3 pt-2 border-t border-[#E8DCC8] text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="font-bold text-[#34251E]">
                          Select Approved DotPe Template
                        </label>
                        <button
                          type="button"
                          onClick={() => void dotpeTemplatesQuery.refetch()}
                          disabled={dotpeTemplatesQuery.isFetching}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#D4C0A5] bg-[#F7F3EC] hover:bg-[#E8DCC8] text-[#34251E] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${dotpeTemplatesQuery.isFetching ? 'animate-spin' : ''}`}
                          />
                          {dotpeTemplatesQuery.isFetching ? 'Fetching...' : 'Fetch Approved Templates'}
                        </button>
                      </div>

                      {dotpeTemplatesQuery.isError && (
                        <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-medium">
                          {(dotpeTemplatesQuery.error as Error)?.message ||
                            'Save your DotPe API Key below first, then click Fetch Approved Templates.'}
                        </div>
                      )}

                      <select
                        value={dotpeTemplateName}
                        onChange={(e) => {
                          const name = e.target.value;
                          setDotpeTemplateName(name);
                          const tpl = (dotpeTemplatesQuery.data?.templates ?? []).find(
                            (t) => t.templateName === name,
                          );
                          if (tpl) {
                            setDotpeTemplateLanguage(tpl.language || 'en');
                            const vars = tpl.components?.body?.variables ?? [];
                            setDotpeTemplateBodyParams(vars.map(() => ''));
                          }
                        }}
                        className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2 font-medium text-[#34251E]"
                      >
                        <option value="">
                          {(dotpeTemplatesQuery.data?.templates ?? []).length === 0
                            ? 'No approved templates loaded yet...'
                            : 'Choose an approved DotPe template...'}
                        </option>
                        {(dotpeTemplatesQuery.data?.templates ?? []).map((t) => (
                          <option key={`${t.templateName}-${t.language}`} value={t.templateName}>
                            {t.templateName} ({t.language}) — {t.templateCategory || 'TEMPLATE'}
                          </option>
                        ))}
                      </select>

                      {selectedDotpeTemplate && (
                        <div className="p-3 rounded-lg bg-[#F7F3EC] border border-[#D4C0A5] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-[#34251E]">
                              Template Preview ({selectedDotpeTemplate.templateName})
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#47785B]/15 text-[#2d573e] font-bold text-[10px]">
                              {selectedDotpeTemplate.templateStatus}
                            </span>
                          </div>
                          {selectedDotpeTemplate.components?.header?.text && (
                            <p className="font-bold text-[#34251E]">
                              Header: {selectedDotpeTemplate.components.header.text}
                            </p>
                          )}
                          <p className="whitespace-pre-line text-[#49352A]">
                            {selectedDotpeTemplate.components?.body?.text ||
                              selectedDotpeTemplate.sampleText}
                          </p>
                          {selectedDotpeTemplate.components?.footer?.text && (
                            <p className="text-[11px] text-[#958273]">
                              {selectedDotpeTemplate.components.footer.text}
                            </p>
                          )}
                          {(selectedDotpeTemplate.components?.buttons?.cta?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {selectedDotpeTemplate.components!.buttons!.cta!.map((btn, i) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center px-2.5 py-1 rounded bg-white border border-[#1B7B47]/40 text-[#1B7B47] font-bold text-[11px]"
                                >
                                  CTA: {btn.text || btn.type || 'Button'}
                                  {btn.phone ? ` (${btn.phone})` : ''}
                                  {btn.url ? ` (${btn.url})` : ''}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {selectedHasHeaderParam && (
                        <div>
                          <label className="block font-bold text-[#34251E] mb-1">
                            Header Variable / Media URL (optional, supports {'{name}'}, {'{coupon}'})
                          </label>
                          <input
                            type="text"
                            value={dotpeTemplateHeaderParam}
                            onChange={(e) => setDotpeTemplateHeaderParam(e.target.value)}
                            placeholder="https://... or text"
                            className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-1.5"
                          />
                        </div>
                      )}

                      {selectedBodyVars.length > 0 && (
                        <div className="space-y-2">
                          <p className="font-bold text-[#34251E]">
                            Template Body Variables (supports {'{name}'}, {'{date}'}, {'{coupon}'}, {'{offer}'})
                          </p>
                          <div className="grid sm:grid-cols-2 gap-2">
                            {selectedBodyVars.map((varName, idx) => (
                              <div key={`${varName}-${idx}`}>
                                <label className="block text-[11px] text-[#6A5243] mb-0.5">
                                  Variable {idx + 1} ({`{{${varName}}}`})
                                </label>
                                <input
                                  type="text"
                                  value={dotpeTemplateBodyParams[idx] ?? ''}
                                  onChange={(e) => {
                                    const next = [...dotpeTemplateBodyParams];
                                    while (next.length < selectedBodyVars.length) next.push('');
                                    next[idx] = e.target.value;
                                    setDotpeTemplateBodyParams(next);
                                  }}
                                  placeholder={idx === 0 ? '{name}' : '{coupon}'}
                                  className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-1.5"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-2 pt-1">
                        <input
                          placeholder="Template name (manual override)"
                          value={dotpeTemplateName}
                          onChange={(e) => setDotpeTemplateName(e.target.value)}
                          className="border border-[#D4C0A5] rounded-lg px-3 py-1.5"
                        />
                        <input
                          placeholder="Language (e.g. en)"
                          value={dotpeTemplateLanguage}
                          onChange={(e) => setDotpeTemplateLanguage(e.target.value)}
                          className="border border-[#D4C0A5] rounded-lg px-3 py-1.5"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!(provider === 'DOTPE' && dotpeUseTemplate) && (
                <>
                  <textarea
                    rows={4}
                    value={greetingMessage}
                    onChange={(e) => setGreetingMessage(e.target.value)}
                    placeholder="Welcome to Motel Divine International, {name}!..."
                    className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#49352A]"
                  />

                  <div className="p-3 rounded-lg border border-[#D4C0A5] bg-white space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[#34251E]">
                        Greeting Image (Optional — auto-compressed on server)
                      </label>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#D4C0A5] bg-[#F7F3EC] text-xs font-bold text-[#34251E] cursor-pointer hover:bg-[#E8DCC8]/70">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingGreetingImg ? 'Uploading...' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          disabled={uploadingGreetingImg}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingGreetingImg(true);
                            try {
                              const fd = new FormData();
                              fd.append('file', file);
                              fd.append('folder', 'offers');
                              const res = await apiFetch<{ url: string }>('/api/uploads', {
                                method: 'POST',
                                body: fd,
                              });
                              setAutoReplyImageUrl(res.url);
                              flash('success', 'Greeting image uploaded & compressed!');
                            } catch (err) {
                              flash(
                                'error',
                                err instanceof Error ? err.message : 'Image upload failed',
                              );
                            } finally {
                              setUploadingGreetingImg(false);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        value={autoReplyImageUrl}
                        onChange={(e) => setAutoReplyImageUrl(e.target.value)}
                        placeholder="/uploads/offers/... or https://..."
                        className="flex-1 bg-white border border-[#D4C0A5] rounded-lg px-3 py-1.5 text-xs"
                      />
                      {autoReplyImageUrl && (
                        <button
                          type="button"
                          onClick={() => setAutoReplyImageUrl('')}
                          className="text-xs font-bold text-[#B94A48] hover:underline px-2 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {autoReplyImageUrl && (
                      <img
                        src={autoReplyImageUrl}
                        alt="Greeting preview"
                        className="max-h-24 rounded border border-[#E8DCC8] object-contain"
                      />
                    )}
                  </div>
                </>
              )}

              <div className="text-xs px-3 py-2 rounded-lg border border-[#D4C0A5] bg-white flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-[#34251E]">Last Greeting Delivery Status: </span>
                  {cfg?.lastAutoReplyStatus ? (
                    <span
                      className={
                        cfg.lastAutoReplyStatus === 'FAILED'
                          ? 'text-[#B94A48] font-bold'
                          : 'text-[#47785B] font-bold'
                      }
                    >
                      {cfg.lastAutoReplyStatus}
                    </span>
                  ) : (
                    <span className="text-[#958273]">Waiting for first guest message</span>
                  )}
                </div>
                {cfg?.lastAutoReplyError && (
                  <p className="w-full text-[11px] text-[#B94A48] break-all">
                    Error: {cfg.lastAutoReplyError}
                  </p>
                )}
              </div>

              {/* Sequential Timed Follow-Up Replies */}
              <div className="pt-3 border-t border-[#D4C0A5]/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#34251E] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Sequential Timed Follow-Up Replies
                    </h4>
                    <p className="text-[11px] text-[#7d6858]">
                      Schedule follow-ups after a guest messages (Minutes / Hours).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAutoReplySequence((prev) => [
                        ...prev,
                        {
                          delayValue: 5,
                          delayUnit: 'MINUTES',
                          message:
                            'Hi {name}, your welcome offer ({offer}) coupon {coupon} is ready! Tap below to explore.',
                          includeOfferLink: true,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4C0A5] bg-white hover:bg-[#E8DCC8]/60 text-xs font-bold text-[#34251E] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Timed Reply
                  </button>
                </div>

                {autoReplySequence.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-[#D4C0A5] bg-white space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#34251E]">Send after</span>
                        <input
                          type="number"
                          min={1}
                          max={1440}
                          value={step.delayValue}
                          onChange={(e) => {
                            const val = Math.max(1, Number(e.target.value) || 1);
                            setAutoReplySequence((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, delayValue: val } : item)),
                            );
                          }}
                          className="w-16 border border-[#D4C0A5] rounded px-2 py-1 text-xs"
                        />
                        <select
                          value={step.delayUnit}
                          onChange={(e) => {
                            const unit = e.target.value === 'HOURS' ? 'HOURS' : 'MINUTES';
                            setAutoReplySequence((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, delayUnit: unit } : item)),
                            );
                          }}
                          className="border border-[#D4C0A5] rounded px-2 py-1 text-xs bg-white"
                        >
                          <option value="MINUTES">Minutes</option>
                          <option value="HOURS">Hours</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAutoReplySequence((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[#B94A48] hover:opacity-80 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={step.message}
                      onChange={(e) =>
                        setAutoReplySequence((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, message: e.target.value } : item)),
                        )
                      }
                      className="w-full border border-[#D4C0A5] rounded-lg px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Step 2: Google Sheets Sync link */}
            <div className="pt-4 border-t border-[#E8DCC8] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#47785B]" />
                <span className="text-sm font-extrabold text-[#34251E]">
                  Step 2 · Google Sheets Auto-Sync
                </span>
              </div>
              <Link
                to="/integrations"
                className="text-xs font-bold text-[#49352A] underline hover:text-[#34251E]"
              >
                Open HotMag Settings →
              </Link>
            </div>

            {/* Step 3: Webhook & API Provider */}
            <div className="pt-4 border-t border-[#E8DCC8] space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#49352A]" />
                <h3 className="text-sm font-extrabold text-[#34251E]">
                  Step 3 · WhatsApp Cloud / DotPe Webhook
                </h3>
              </div>

              <div className="p-3.5 rounded-xl border border-[#E8DCC8] bg-[#F7F3EC]/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-bold text-[#34251E] block">Webhook Callback URL:</span>
                  <code className="text-[#49352A] break-all">{activeWebhookUrl}</code>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy('webhook', activeWebhookUrl)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D4C0A5] bg-white font-bold text-[#34251E] cursor-pointer"
                >
                  {copiedKey === 'webhook' ? <Check className="w-3.5 h-3.5 text-[#47785B]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'webhook' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="text-xs">
                <label className="block font-bold text-[#34251E] mb-1">WhatsApp API Provider</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as 'META' | 'DOTPE')}
                  className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3.5 py-2 text-sm"
                >
                  <option value="DOTPE">DotPe WhatsApp API</option>
                  <option value="META">Meta WhatsApp Cloud API</option>
                </select>
              </div>

              {provider === 'DOTPE' ? (
                <div className="p-4 rounded-xl bg-[#ECFDF3]/70 border border-[#86EFAC] grid sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#166534] mb-1">
                      DotPe WABA Number (with 91)
                    </label>
                    <input
                      value={dotpeWabaNumber}
                      onChange={(e) => setDotpeWabaNumber(e.target.value)}
                      placeholder="e.g. 917060111542"
                      className="w-full bg-white border border-[#86EFAC] rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#166534] mb-1">
                      DotPe API Key{' '}
                      {cfg?.dotpeApiKeyConfigured && (
                        <span className="text-[10px] font-normal">
                          (Saved ••••{cfg.dotpeApiKeyHint || ''})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={dotpeApiKey}
                      onChange={(e) => setDotpeApiKey(e.target.value)}
                      placeholder="Leave blank to keep saved key"
                      className="w-full bg-white border border-[#86EFAC] rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#34251E] mb-1">
                        Webhook Verify Token
                      </label>
                      <input
                        value={webhookVerifyToken}
                        onChange={(e) => setWebhookVerifyToken(e.target.value)}
                        className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#34251E] mb-1">
                        Meta Phone Number ID
                      </label>
                      <input
                        value={phoneNumberId}
                        onChange={(e) => setPhoneNumberId(e.target.value)}
                        className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#34251E] mb-1">WABA ID</label>
                      <input
                        value={wabaId}
                        onChange={(e) => setWabaId(e.target.value)}
                        className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#34251E] mb-1">
                        Meta App Secret{' '}
                        {cfg?.metaAppSecretConfigured && (
                          <span className="text-[10px] text-[#47785B]">(Saved)</span>
                        )}
                      </label>
                      <input
                        type="password"
                        value={metaAppSecret}
                        onChange={(e) => setMetaAppSecret(e.target.value)}
                        placeholder="Leave blank to keep saved"
                        className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-[#34251E] mb-1">
                      Permanent Access Token{' '}
                      {cfg?.metaAccessTokenConfigured && (
                        <span className="text-[10px] text-[#47785B]">(Saved)</span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={metaAccessToken}
                      onChange={(e) => setMetaAccessToken(e.target.value)}
                      placeholder="Leave blank to keep saved"
                      className="w-full bg-white border border-[#D4C0A5] rounded-lg px-3 py-2"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-[#49352A] hover:bg-[#34251E] text-[#f7f3ec] text-sm font-extrabold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save WhatsApp Settings'}
              </button>
            </div>
          </form>
        </div>

        {/* Step 4: Sticky Direct WhatsApp QR Code Card */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#D4C0A5] p-6 space-y-5 text-center lg:sticky lg:top-16 shadow-2xs">
          <div>
            <h2 className="text-xl font-extrabold text-[#34251E]">
              Step 4 · Direct WhatsApp QR Code
            </h2>
            <p className="text-xs text-[#47785B] font-semibold mt-0.5">
              Scanning opens WhatsApp directly with your pre-filled message
            </p>
          </div>

          {cfgQuery.data?.qrDataUrl && (
            <div className="bg-[#F7F3EC] p-5 rounded-xl border border-[#D4C0A5] inline-block">
              <img src={cfgQuery.data.qrDataUrl} alt="WhatsApp QR" className="w-48 h-48 mx-auto" />
            </div>
          )}

          <p className="text-xs text-[#958273] break-all px-2">{qrTarget}</p>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <a
              href={`${liveOrigin}/api/channels/whatsapp/qr/download?format=png`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4C0A5] bg-white font-bold text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" /> Download PNG
            </a>
            <a
              href={`${liveOrigin}/api/channels/whatsapp/qr/download?format=svg`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4C0A5] bg-white font-bold text-[#34251E] hover:bg-[#F7F3EC]"
            >
              <Download className="w-3.5 h-3.5" /> Download SVG
            </a>
            <button
              type="button"
              onClick={() => void handleCopy('qrLink', qrTarget)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4C0A5] bg-white font-bold text-[#34251E] hover:bg-[#F7F3EC] cursor-pointer"
            >
              {copiedKey === 'qrLink' ? <Check className="w-3.5 h-3.5 text-[#47785B]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'qrLink' ? 'Copied' : 'Copy Link'}
            </button>
            <a
              href={qrTarget}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#49352A] text-white font-bold hover:bg-[#34251E]"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Preview WhatsApp
            </a>
          </div>

          <div className="pt-2 border-t border-[#E8DCC8]">
            <button
              type="button"
              onClick={() => void handleRegenerateQr()}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6A5243] hover:text-[#34251E] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Regenerate QR
            </button>
          </div>
        </div>
      </div>

      {/* Received WhatsApp Leads Table (Grouped by Guest & Day) */}
      <div className="bg-white rounded-xl border border-[#D4C0A5] overflow-hidden shadow-2xs">
        <div className="p-5 border-b border-[#E8DCC8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#34251E]">
              Received WhatsApp Leads
            </h2>
            <p className="text-xs text-[#958273]">
              Same-day messages from the same guest group into one expandable row
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#958273] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search name, phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-white border border-[#D4C0A5] rounded-lg pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => void logsQuery.refetch()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D4C0A5] text-xs font-bold hover:bg-[#F7F3EC] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* Compact Simulate Lead Bar for Testing */}
        <form
          onSubmit={handleSimulateLead}
          className="px-5 py-3 bg-[#F7F3EC]/70 border-b border-[#E8DCC8] flex flex-wrap items-center gap-2 text-xs"
        >
          <span className="font-bold text-[#49352A]">Test Incoming Lead:</span>
          <input
            value={simName}
            onChange={(e) => setSimName(e.target.value)}
            placeholder="Guest Name"
            className="bg-white border border-[#D4C0A5] rounded px-2.5 py-1 w-36"
          />
          <input
            value={simPhone}
            onChange={(e) => setSimPhone(e.target.value)}
            placeholder="Mobile Number"
            className="bg-white border border-[#D4C0A5] rounded px-2.5 py-1 w-36"
          />
          <input
            value={simMessage}
            onChange={(e) => setSimMessage(e.target.value)}
            placeholder="Message (optional)"
            className="bg-white border border-[#D4C0A5] rounded px-2.5 py-1 flex-1 min-w-[160px]"
          />
          <button
            type="submit"
            className="px-3 py-1 rounded bg-[#49352A] text-white font-bold cursor-pointer"
          >
            Simulate
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F7F3EC] border-b border-[#D4C0A5] uppercase text-[#958273]">
              <tr>
                <th className="p-3">Customer Name &amp; Messages</th>
                <th className="p-3">WhatsApp Number</th>
                <th className="p-3">Date</th>
                <th className="p-3">Time</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DCC8]">
              {(logsQuery.data?.logs ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#958273]">
                    No WhatsApp leads recorded yet.
                  </td>
                </tr>
              ) : (
                (logsQuery.data?.logs ?? []).map((log) => {
                  const dt = new Date(log.lastSeenAt || log.createdAt);
                  const isOpen = openMsgLogId === log.id;
                  return (
                    <tr key={log.id} className="hover:bg-[#F7F3EC]/50 align-top">
                      <td className="p-3">
                        <div className="font-bold text-[#34251E]">{log.name}</div>
                        <div className="text-[#6a5243] mt-0.5">{log.lastMessage || '—'}</div>
                        {log.messageCount > 1 && (
                          <button
                            type="button"
                            onClick={() => setOpenMsgLogId(isOpen ? null : log.id)}
                            className="mt-1 text-[11px] font-bold text-[#49352A] underline cursor-pointer"
                          >
                            {isOpen ? 'Hide' : `Show ${log.messageCount} messages`}
                          </button>
                        )}
                        {isOpen && (
                          <div className="mt-2 space-y-1 bg-[#F7F3EC] border border-[#D4C0A5] rounded-lg p-2">
                            {(log.messages ?? []).map((m, idx) => (
                              <div key={idx} className="text-[11px] text-[#34251E]">
                                <strong>{new Date(m.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}:</strong>{' '}
                                {m.text}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-3 font-mono text-[#6a5243] whitespace-nowrap">{log.phone}</td>
                      <td className="p-3 text-[#6a5243] whitespace-nowrap">
                        {dt.toLocaleDateString('en-IN')}
                      </td>
                      <td className="p-3 text-[#6a5243] whitespace-nowrap">
                        {dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {log.bookingId && (
                            <button
                              type="button"
                              onClick={() => navigate(`/folio/${log.bookingId}`)}
                              className="px-2.5 py-1 rounded-lg bg-[#1B7B47] hover:bg-[#156339] text-white font-bold cursor-pointer"
                            >
                              View
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/channels/customer-logs/${log.id}/reprint`, {
                                method: 'POST',
                              });
                              flash('success', `Reprint sent to HotMag Reception for ${log.name}!`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#34251e] hover:bg-[#49352a] text-white font-bold cursor-pointer"
                          >
                            Reprint
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function cfgDataUrl(data?: { waMeUrl?: string; publicWaUrl?: string }) {
  return data?.waMeUrl || data?.publicWaUrl || '';
}
function cfgDataFallback(primary: string, origin: string, slug: string) {
  return primary || `${origin}/wa/${slug || 'motel-divine'}`;
}
