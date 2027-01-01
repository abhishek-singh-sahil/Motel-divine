import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Save,
  Send,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface AutoWaSettings {
  provider: string;
  enabled: boolean;
  businessName: string;
  hotelImageUrl: string;
  usingCustomHotelImage: boolean;
  dotpeConfigured: boolean;
  autoBookingWaEnabled: boolean;
  autoCheckinWaEnabled: boolean;
  autoPrebookedCheckinWaEnabled: boolean;
  autoBookingWaMessage: string;
  autoCheckinWaMessage: string;
  autoBookingWaTemplateName: string;
  autoBookingWaTemplateLang: string;
  autoBookingWaTemplateHeader: string;
  autoBookingWaTemplateParams: string[];
  autoCheckinWaTemplateName: string;
  autoCheckinWaTemplateLang: string;
  autoCheckinWaTemplateHeader: string;
  autoCheckinWaTemplateParams: string[];
  lastBookingWaStatus: string;
  lastBookingWaError: string;
  lastBookingWaAt: string | null;
}

const VARS = [
  '{name}',
  '{hotel}',
  '{checkIn}',
  '{checkOut}',
  '{roomNo}',
  '{ref}',
  '{voucherLink}',
  '{profileLink}',
];

function renderPreview(tpl: string, kind: 'BOOKING' | 'CHECKIN', hotel: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pms.moteldivine.in';
  const profileLink = `${origin}/guest/JAZ5qieccf`;
  const voucherLink = `${origin}/guest/JAZ5qieccf/bv1`;
  return String(tpl || '')
    .replace(/\{name\}/gi, 'Abhishek Singh')
    .replace(/\{hotel\}/gi, hotel || 'Motel Divine International')
    .replace(/\{checkIn\}/gi, '05 Jan 2027')
    .replace(/\{checkOut\}/gi, '07 Jan 2027')
    .replace(/\{roomNo\}/gi, '202')
    .replace(/\{ref\}/gi, 'MD-240918-42')
    .replace(/\{voucherLink\}/gi, voucherLink)
    .replace(/\{profileLink\}/gi, profileLink)
    .replace(/\{link\}/gi, kind === 'BOOKING' ? voucherLink : profileLink);
}

export function AutoWhatsAppSettingsCard() {
  const { data, refetch } = useQuery({
    queryKey: ['admin-auto-whatsapp'],
    queryFn: () => apiFetch<{ settings: AutoWaSettings }>('/api/admin/auto-whatsapp'),
  });

  const templatesQuery = useQuery({
    queryKey: ['dotpe-templates-admin'],
    queryFn: () =>
      apiFetch<{ templates: { templateName: string; language?: string; templateStatus?: string }[] }>(
        '/api/channels/whatsapp/dotpe/templates',
      ),
    enabled: Boolean(data?.settings.dotpeConfigured),
    retry: false,
  });

  const [bookingEnabled, setBookingEnabled] = useState(true);
  const [checkinEnabled, setCheckinEnabled] = useState(true);
  const [prebookedCheckinEnabled, setPrebookedCheckinEnabled] = useState(false);
  const [bookingMsg, setBookingMsg] = useState('');
  const [checkinMsg, setCheckinMsg] = useState('');

  const [bookingTplName, setBookingTplName] = useState('');
  const [bookingTplLang, setBookingTplLang] = useState('en');
  const [bookingTplHeader, setBookingTplHeader] = useState('');
  const [bookingTplParams, setBookingTplParams] = useState('');

  const [checkinTplName, setCheckinTplName] = useState('');
  const [checkinTplLang, setCheckinTplLang] = useState('en');
  const [checkinTplHeader, setCheckinTplHeader] = useState('');
  const [checkinTplParams, setCheckinTplParams] = useState('');

  const [saving, setSaving] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [testKind, setTestKind] = useState<'BOOKING' | 'CHECKIN'>('BOOKING');
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const s = data?.settings;
    if (!s) return;
    setBookingEnabled(s.autoBookingWaEnabled);
    setCheckinEnabled(s.autoCheckinWaEnabled);
    setPrebookedCheckinEnabled(s.autoPrebookedCheckinWaEnabled);
    setBookingMsg(s.autoBookingWaMessage);
    setCheckinMsg(s.autoCheckinWaMessage);
    setBookingTplName(s.autoBookingWaTemplateName || '');
    setBookingTplLang(s.autoBookingWaTemplateLang || 'en');
    setBookingTplHeader(s.autoBookingWaTemplateHeader || '');
    setBookingTplParams((s.autoBookingWaTemplateParams || []).join(', '));
    setCheckinTplName(s.autoCheckinWaTemplateName || '');
    setCheckinTplLang(s.autoCheckinWaTemplateLang || 'en');
    setCheckinTplHeader(s.autoCheckinWaTemplateHeader || '');
    setCheckinTplParams((s.autoCheckinWaTemplateParams || []).join(', '));
  }, [data?.settings]);

  const s = data?.settings;
  const hotelName = s?.businessName || 'Motel Divine International';

  const insertVar = (target: 'BOOKING' | 'CHECKIN', token: string) => {
    if (target === 'BOOKING') setBookingMsg((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
    else setCheckinMsg((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const splitParams = (raw: string) =>
        raw
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
      await apiFetch('/api/admin/auto-whatsapp', {
        method: 'PUT',
        body: JSON.stringify({
          autoBookingWaEnabled: bookingEnabled,
          autoCheckinWaEnabled: checkinEnabled,
          autoPrebookedCheckinWaEnabled: prebookedCheckinEnabled,
          autoBookingWaMessage: bookingMsg.trim(),
          autoCheckinWaMessage: checkinMsg.trim(),
          autoBookingWaTemplateName: bookingTplName.trim(),
          autoBookingWaTemplateLang: bookingTplLang.trim() || 'en',
          autoBookingWaTemplateHeader: bookingTplHeader.trim(),
          autoBookingWaTemplateParams: splitParams(bookingTplParams),
          autoCheckinWaTemplateName: checkinTplName.trim(),
          autoCheckinWaTemplateLang: checkinTplLang.trim() || 'en',
          autoCheckinWaTemplateHeader: checkinTplHeader.trim(),
          autoCheckinWaTemplateParams: splitParams(checkinTplParams),
        }),
      });
      await refetch();
      setFeedback({ type: 'ok', text: 'Auto WhatsApp message settings saved.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testPhone.trim()) {
      setFeedback({ type: 'err', text: 'Enter a 10-digit WhatsApp number to send a test message.' });
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ ok: boolean; error?: string; mode: string }>(
        '/api/admin/auto-whatsapp/test',
        {
          method: 'POST',
          body: JSON.stringify({ kind: testKind, phone: testPhone.trim() }),
        },
      );
      await refetch();
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: `Test ${testKind === 'BOOKING' ? 'Booking Voucher' : 'Direct Check-In'} WhatsApp sent (${res.mode})!`,
        });
      } else {
        setFeedback({ type: 'err', text: res.error || 'WhatsApp test send failed.' });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send test WhatsApp.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="bg-[#f7f3ec] rounded-xl border-2 border-[#d4c0a5] overflow-hidden text-xs text-[#302720]">
      <div className="bg-[#34251e] text-[#f7f3ec] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#e8dcc8]" />
          <div>
            <div className="font-extrabold text-sm">Auto WhatsApp Messages (Booking &amp; Check-In)</div>
            <div className="text-[11px] text-[#d4c0a5]">
              Sends voucher link on Booking (Manual + ResAvenue) &amp; guest profile link on Direct Check-In using your HotMag hotel image.
            </div>
          </div>
        </div>
        {s?.lastBookingWaStatus && (
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
              s.lastBookingWaStatus.includes('SENT')
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-rose-100 text-rose-800'
            }`}
            title={s.lastBookingWaError || ''}
          >
            Last: {s.lastBookingWaStatus}
          </span>
        )}
      </div>

      <div className="p-4 space-y-4">
        {/* Hotel Image Pulled From HotMag WhatsApp Settings */}
        <div className="bg-white rounded-xl border border-[#d4c0a5] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {s?.hotelImageUrl ? (
              <img
                src={s.hotelImageUrl}
                alt="HotMag WhatsApp Hotel Image"
                className="w-16 h-12 rounded-lg object-cover border border-[#d4c0a5] shrink-0"
              />
            ) : (
              <div className="w-16 h-12 rounded-lg bg-[#e8dcc8] flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5 text-[#49352a]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-[#34251e]">
                {s?.usingCustomHotelImage
                  ? 'Using Hotel Image from HotMag WhatsApp Settings'
                  : 'Using Default Motel Divine Exterior Photo'}
              </div>
              <div className="text-[11px] text-[#7c6a5b] truncate max-w-md">
                {s?.hotelImageUrl || '/motel-divine-exterior.webp'}
              </div>
            </div>
          </div>
          <Link
            to="/whatsapp"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#b08968] bg-[#f7f3ec] hover:bg-[#e8dcc8] font-bold text-[#34251e] shrink-0"
          >
            Change Image in HotMag <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="flex items-center justify-between gap-2 bg-white p-3 rounded-lg border border-[#d4c0a5] cursor-pointer">
            <span className="font-bold">Auto-send on Booking (Manual &amp; ResAvenue)</span>
            <input
              type="checkbox"
              checked={bookingEnabled}
              onChange={(e) => setBookingEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#5c3d28] shrink-0"
            />
          </label>
          <label className="flex items-center justify-between gap-2 bg-white p-3 rounded-lg border border-[#d4c0a5] cursor-pointer">
            <span className="font-bold">Auto-send on Direct Check-In</span>
            <input
              type="checkbox"
              checked={checkinEnabled}
              onChange={(e) => setCheckinEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#5c3d28] shrink-0"
            />
          </label>
          <label className="flex items-center justify-between gap-2 bg-white p-3 rounded-lg border border-[#d4c0a5] cursor-pointer">
            <span className="font-bold">Also send on Pre-Booked Check-In</span>
            <input
              type="checkbox"
              checked={prebookedCheckinEnabled}
              onChange={(e) => setPrebookedCheckinEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#5c3d28] shrink-0"
            />
          </label>
        </div>

        {/* Editable Message Templates + Live WhatsApp Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Booking Voucher Message */}
          <div className="bg-white rounded-xl border border-[#d4c0a5] p-3 space-y-2.5">
            <div className="font-extrabold text-[#34251e]">
              1. Booking Message (sends Voucher Link)
            </div>
            <textarea
              rows={4}
              value={bookingMsg}
              onChange={(e) => setBookingMsg(e.target.value)}
              className="w-full p-2.5 border border-[#c8ab8a] rounded-lg focus:outline-none focus:border-[#5c3d28] text-xs"
            />
            <div className="flex flex-wrap gap-1">
              {VARS.map((tok) => (
                <button
                  key={`b-${tok}`}
                  type="button"
                  onClick={() => insertVar('BOOKING', tok)}
                  className="px-2 py-0.5 rounded bg-[#f7f3ec] hover:bg-[#e8dcc8] border border-[#d4c0a5] font-mono text-[10px] font-semibold cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>
            <div className="rounded-lg bg-[#e7f8e8] border border-[#bce3bf] p-2.5 space-y-2">
              <div className="text-[10px] font-bold uppercase text-emerald-900">WhatsApp Preview</div>
              {s?.hotelImageUrl && (
                <img
                  src={s.hotelImageUrl}
                  alt="Preview"
                  className="w-full h-28 object-cover rounded-md"
                />
              )}
              <div className="whitespace-pre-wrap text-[11px] leading-relaxed text-[#1f2937] break-words">
                {renderPreview(bookingMsg, 'BOOKING', hotelName)}
              </div>
            </div>
          </div>

          {/* Direct Check-In Message */}
          <div className="bg-white rounded-xl border border-[#d4c0a5] p-3 space-y-2.5">
            <div className="font-extrabold text-[#34251e]">
              2. Direct Check-In Message (sends Profile Link)
            </div>
            <textarea
              rows={4}
              value={checkinMsg}
              onChange={(e) => setCheckinMsg(e.target.value)}
              className="w-full p-2.5 border border-[#c8ab8a] rounded-lg focus:outline-none focus:border-[#5c3d28] text-xs"
            />
            <div className="flex flex-wrap gap-1">
              {VARS.map((tok) => (
                <button
                  key={`c-${tok}`}
                  type="button"
                  onClick={() => insertVar('CHECKIN', tok)}
                  className="px-2 py-0.5 rounded bg-[#f7f3ec] hover:bg-[#e8dcc8] border border-[#d4c0a5] font-mono text-[10px] font-semibold cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>
            <div className="rounded-lg bg-[#e7f8e8] border border-[#bce3bf] p-2.5 space-y-2">
              <div className="text-[10px] font-bold uppercase text-emerald-900">WhatsApp Preview</div>
              {s?.hotelImageUrl && (
                <img
                  src={s.hotelImageUrl}
                  alt="Preview"
                  className="w-full h-28 object-cover rounded-md"
                />
              )}
              <div className="whitespace-pre-wrap text-[11px] leading-relaxed text-[#1f2937] break-words">
                {renderPreview(checkinMsg, 'CHECKIN', hotelName)}
              </div>
            </div>
          </div>
        </div>

        {/* Optional Approved DotPe Template Overrides */}
        <details className="bg-white rounded-xl border border-[#d4c0a5] p-3">
          <summary className="flex items-center justify-between cursor-pointer font-bold text-[#34251e] list-none">
            <span>Optional: Approved DotPe Template Mapping (recommended for first-time numbers)</span>
            <ChevronDown className="w-4 h-4 text-[#7c6a5b]" />
          </summary>
          <p className="text-[11px] text-[#7c6a5b] mt-2">
            WhatsApp Business API allows free-form image messages only within 24 hours after a guest messages you. To deliver reliably to brand-new OTA/walk-in guests, create an approved utility template in DotPe (with an Image header + variables) and enter its name below. Leave blank to send the custom free-form message above.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
            <div className="space-y-2 border border-[#e8dcc8] rounded-lg p-2.5">
              <div className="font-bold text-[#49352a]">Booking Template</div>
              <input
                list="dotpe-tpl-list"
                placeholder="Template name (optional)"
                value={bookingTplName}
                onChange={(e) => setBookingTplName(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#c8ab8a] rounded"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="Lang (en)"
                  value={bookingTplLang}
                  onChange={(e) => setBookingTplLang(e.target.value)}
                  className="px-2 py-1.5 border border-[#c8ab8a] rounded"
                />
                <input
                  placeholder="Header image URL (auto if blank)"
                  value={bookingTplHeader}
                  onChange={(e) => setBookingTplHeader(e.target.value)}
                  className="col-span-2 px-2 py-1.5 border border-[#c8ab8a] rounded"
                />
              </div>
              <input
                placeholder="Body vars comma-separated, e.g. {name}, {checkIn}, {voucherLink}"
                value={bookingTplParams}
                onChange={(e) => setBookingTplParams(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#c8ab8a] rounded font-mono text-[11px]"
              />
            </div>

            <div className="space-y-2 border border-[#e8dcc8] rounded-lg p-2.5">
              <div className="font-bold text-[#49352a]">Direct Check-In Template</div>
              <input
                list="dotpe-tpl-list"
                placeholder="Template name (optional)"
                value={checkinTplName}
                onChange={(e) => setCheckinTplName(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#c8ab8a] rounded"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="Lang (en)"
                  value={checkinTplLang}
                  onChange={(e) => setCheckinTplLang(e.target.value)}
                  className="px-2 py-1.5 border border-[#c8ab8a] rounded"
                />
                <input
                  placeholder="Header image URL (auto if blank)"
                  value={checkinTplHeader}
                  onChange={(e) => setCheckinTplHeader(e.target.value)}
                  className="col-span-2 px-2 py-1.5 border border-[#c8ab8a] rounded"
                />
              </div>
              <input
                placeholder="Body vars comma-separated, e.g. {name}, {roomNo}, {profileLink}"
                value={checkinTplParams}
                onChange={(e) => setCheckinTplParams(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#c8ab8a] rounded font-mono text-[11px]"
              />
            </div>
          </div>
          <datalist id="dotpe-tpl-list">
            {(templatesQuery.data?.templates ?? []).map((t) => (
              <option key={t.templateName} value={t.templateName} />
            ))}
          </datalist>
        </details>

        {s?.lastBookingWaError && (
          <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
            Last delivery error: {s.lastBookingWaError}
          </div>
        )}

        {feedback && (
          <div
            className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Save + Live Test Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#34251e] hover:bg-[#49352a] text-[#f7f3ec] font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Saving…' : 'Save Auto-WhatsApp Settings'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={testKind}
              onChange={(e) => setTestKind(e.target.value as 'BOOKING' | 'CHECKIN')}
              className="px-2.5 py-2 border border-[#c8ab8a] rounded-lg bg-white font-semibold"
            >
              <option value="BOOKING">Test Booking Voucher</option>
              <option value="CHECKIN">Test Check-In Profile</option>
            </select>
            <input
              placeholder="10-digit WhatsApp No."
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              className="w-40 px-2.5 py-2 border border-[#c8ab8a] rounded-lg bg-white"
            />
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleSendTest()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {testing ? 'Sending…' : 'Send Test'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
