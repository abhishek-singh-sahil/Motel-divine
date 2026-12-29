import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Power,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';

const DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
  'DEFAULT',
] as const;

type DayOfWeek = (typeof DAYS)[number];

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
  DEFAULT: 'Default Fallback',
};

const DEFAULT_CONTACTS = `Front Office / Reception: 8755597540
Room Service: 7455003325`;

const SAMPLE_MENU_HIGHLIGHTS = `COMBO MEALS
Shahi Paneer + 3 Roti | ₹185
2 Pieces Butter Chicken + 3 Roti | ₹235
Dal Fry with Rice Meal (Box) | ₹165*
Egg Curry with Rice Meal (Box) | ₹235

BAR OFFERS
2 Peg Whisky + Chana Chaat + Papad | ₹225
2 Peg Rum + Peanut Chaat + Finger Chips | ₹350`;

function parseContactLine(raw: string): { label: string; value: string } {
  const line = raw.trim();
  const colonIdx = line.indexOf(':');
  if (colonIdx !== -1) {
    return { label: line.slice(0, colonIdx).trim(), value: line.slice(colonIdx + 1).trim() };
  }
  const m = line.match(/^(.+?)\s+([+\d][\d\s-]{5,})$/);
  if (m) return { label: m[1].trim(), value: m[2].trim() };
  return { label: line, value: '' };
}

function parseMenuLine(
  raw: string,
): { type: 'header'; text: string } | { type: 'item'; left: string; right: string } {
  const line = raw.trim();
  if (line.includes('|')) {
    const [left, ...rest] = line.split('|');
    return { type: 'item', left: left.trim(), right: rest.join('|').trim() };
  }
  const m = line.match(/^(.+?)\s+(₹\s*\d+[\d,.*]*)$/i);
  if (m) {
    return { type: 'item', left: m[1].trim(), right: m[2].replace(/\s+/g, '') };
  }
  return { type: 'header', text: line };
}

interface OfferRow {
  id: string;
  dayOfWeek: DayOfWeek;
  title: string;
  discountText: string;
  couponPrefix: string;
  validHours: string;
  printDelayMinutes: number;
  landingPageUrl: string;
  paymentQrDataUrl: string;
  hotelLogoDataUrl: string;
  menuHighlights: string;
  importantContacts: string;
  termsAndConditions: string;
  isActive: boolean;
}

export default function DailyOffersPage() {
  const dynamicDefaultUrl = `${window.location.origin}/motelmenu`;

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('MONDAY');
  const [previewTab, setPreviewTab] = useState<'offer' | 'room-query'>('offer');
  const [offerTitle, setOfferTitle] = useState('Welcome to Motel Divine');
  const [discountText, setDiscountText] = useState('Flat 15% OFF on Dine-In & Room Dining');
  const [couponPrefix, setCouponPrefix] = useState('DIVINE');
  const [validHours, setValidHours] = useState('12:00 PM – 11:00 PM');
  const [printDelayMinutes, setPrintDelayMinutes] = useState(0);
  const [landingPageUrl, setLandingPageUrl] = useState(dynamicDefaultUrl);
  const [paymentQrDataUrl, setPaymentQrDataUrl] = useState('');
  const [hotelLogoDataUrl, setHotelLogoDataUrl] = useState('');
  const [importantContacts, setImportantContacts] = useState(DEFAULT_CONTACTS);
  const [menuHighlights, setMenuHighlights] = useState('');
  const [termsAndConditions, setTermsAndConditions] = useState(
    'Valid on dine-in or stay during active hours. One coupon per check-in.',
  );
  const [isActive, setIsActive] = useState(true);
  const [applyMediaToAllDays, setApplyMediaToAllDays] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { data, refetch } = useQuery({
    queryKey: ['daily-offers-all'],
    queryFn: () => apiFetch<{ offers: OfferRow[] }>('/api/channels/offers'),
  });

  const offers = data?.offers ?? [];
  const offerByDay = new Map(offers.map((o) => [o.dayOfWeek, o]));

  useEffect(() => {
    const existing = offerByDay.get(selectedDay);
    if (existing) {
      setOfferTitle(existing.title);
      setDiscountText(existing.discountText);
      setCouponPrefix(existing.couponPrefix);
      setValidHours(existing.validHours);
      setPrintDelayMinutes(existing.printDelayMinutes || 0);
      setLandingPageUrl(existing.landingPageUrl || dynamicDefaultUrl);
      setPaymentQrDataUrl(existing.paymentQrDataUrl || '');
      setHotelLogoDataUrl(existing.hotelLogoDataUrl || '');
      setImportantContacts(existing.importantContacts || DEFAULT_CONTACTS);
      setMenuHighlights(existing.menuHighlights || '');
      setTermsAndConditions(existing.termsAndConditions || '');
      setIsActive(existing.isActive);
    } else {
      setOfferTitle(`${DAY_LABELS[selectedDay]} Special Welcome`);
      setDiscountText('Complimentary Welcome Drink / 10% OFF');
      setCouponPrefix('DIVINE');
      setValidHours('24 Hours');
      setPrintDelayMinutes(0);
      setLandingPageUrl(dynamicDefaultUrl);
      setPaymentQrDataUrl('');
      setHotelLogoDataUrl('');
      setImportantContacts(DEFAULT_CONTACTS);
      setMenuHighlights(selectedDay === 'SATURDAY' ? SAMPLE_MENU_HIGHLIGHTS : '');
      setTermsAndConditions('Valid on dine-in or stay during active hours. One coupon per check-in.');
      setIsActive(true);
    }
  }, [selectedDay, data?.offers]);

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string) => void,
    size = 280,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice({ type: 'success', text: 'Uploading image...' });
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        canvas.toBlob(async (blob) => {
          if (!blob) return;
          try {
            const fd = new FormData();
            fd.append('file', new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' }));
            fd.append('folder', 'offers');
            const res = await apiFetch<{ url: string }>('/api/uploads', {
              method: 'POST',
              body: fd,
            });
            setter(res.url);
            setNotice({
              type: 'success',
              text: applyMediaToAllDays
                ? 'Image uploaded. Click Save to apply to all days (Mon–Sun + Default).'
                : 'Image uploaded. Click Save to apply.',
            });
          } catch (err) {
            setNotice({
              type: 'error',
              text: err instanceof Error ? err.message : 'Failed to upload image.',
            });
          }
        }, 'image/png');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await apiFetch('/api/channels/offers', {
        method: 'POST',
        body: JSON.stringify({
          dayOfWeek: selectedDay,
          title: offerTitle,
          discountText,
          couponPrefix: couponPrefix.toUpperCase(),
          validHours,
          printDelayMinutes: Number(printDelayMinutes),
          landingPageUrl,
          paymentQrDataUrl,
          hotelLogoDataUrl,
          importantContacts,
          menuHighlights,
          termsAndConditions,
          isActive,
          applyMediaToAllDays,
        }),
      });
      setNotice({
        type: 'success',
        text: applyMediaToAllDays
          ? `Saved ${DAY_LABELS[selectedDay]} offer (Logo & QR applied to all days).`
          : `Saved ${DAY_LABELS[selectedDay]} offer.`,
      });
      await refetch();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save offer.',
      });
    } finally {
      setSaving(false);
    }
  };

  const sampleCoupon = `${(couponPrefix || 'DIVINE').toUpperCase()}-${selectedDay}-4821`;

  return (
    <div className="w-full space-y-5 bg-[#f7f3ec] -m-1 p-4 rounded-2xl border border-[#d4c0a5] text-[#302720]">
      <div className="border-b border-[#d4c0a5] pb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.15em] text-[#958273] font-bold">
            Motel Divine · Post-Capture Automation
          </p>
          <h1 className="text-2xl font-bold text-[#34251e] mt-0.5">
            Daily Offers &amp; Thermal Coupon Designer
          </h1>
          <p className="text-xs text-[#958273] mt-0.5">
            Configure day-wise coupons, print delay timing, and preview the exact 80mm thermal slips.
          </p>
        </div>
        <a
          href={dynamicDefaultUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#34251e] hover:bg-[#49352a] text-white text-xs font-bold"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Preview /motelmenu
        </a>
      </div>

      {/* Day Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {DAYS.map((day) => {
          const item = offerByDay.get(day);
          const selected = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                selected
                  ? 'bg-[#34251e] text-white border-[#34251e]'
                  : 'bg-white text-[#34251e] border-[#d4c0a5] hover:bg-[#f7f3ec]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold">
                  {day === 'DEFAULT' ? 'Default' : day.slice(0, 3)}
                </span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    item?.isActive ? 'bg-[#47785b]' : item ? 'bg-[#958273]' : 'bg-[#d4c0a5]'
                  }`}
                />
              </div>
              <p
                className={`text-[11px] mt-1 truncate ${
                  selected ? 'text-[#e8dcc8]' : 'text-[#958273]'
                }`}
              >
                {item ? item.title : 'Not set'}
              </p>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 font-semibold ${
            notice.type === 'success'
              ? 'border-[#47785b]/40 bg-[#47785b]/10 text-[#47785b]'
              : 'border-[#b94a48]/40 bg-[#b94a48]/10 text-[#b94a48]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white rounded-xl border border-[#d4c0a5] p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#34251e] flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#49352a]" />
              {DAY_LABELS[selectedDay]} Offer Settings
            </h2>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#34251e] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#34251e]"
              />
              <Power className="w-3.5 h-3.5" />
              Active
            </label>
          </div>

          <div>
            <label className="block font-semibold text-[#34251e] mb-1">Offer Title</label>
            <input
              required
              value={offerTitle}
              onChange={(e) => setOfferTitle(e.target.value)}
              className="w-full px-3 py-2 border border-[#d4c0a5] rounded-lg bg-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#34251e] mb-1">Discount / Perk Details</label>
            <input
              required
              value={discountText}
              onChange={(e) => setDiscountText(e.target.value)}
              className="w-full px-3 py-2 border border-[#d4c0a5] rounded-lg bg-white"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-[#34251e] mb-1">Coupon Prefix</label>
              <input
                required
                maxLength={24}
                value={couponPrefix}
                onChange={(e) => setCouponPrefix(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-[#d4c0a5] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#34251e] mb-1">
                Print Delay (Minutes)
              </label>
              <input
                type="number"
                min={0}
                max={1440}
                value={printDelayMinutes}
                onChange={(e) => setPrintDelayMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#d4c0a5] rounded-lg"
              />
              <p className="text-[10px] text-[#958273] mt-0.5">0 = instant print</p>
            </div>
            <div>
              <label className="block font-semibold text-[#34251e] mb-1">Valid Hours</label>
              <input
                value={validHours}
                onChange={(e) => setValidHours(e.target.value)}
                className="w-full px-3 py-2 border border-[#d4c0a5] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#34251e] mb-1">
              Static Landing Page URL (Printed as QR on Slip)
            </label>
            <input
              type="url"
              required
              value={landingPageUrl}
              onChange={(e) => setLandingPageUrl(e.target.value)}
              className="w-full px-3 py-2 border border-[#d4c0a5] rounded-lg font-mono"
            />
          </div>

          {/* Hotel Logo Upload */}
          <div className="p-3.5 rounded-lg border border-[#d4c0a5] bg-[#f7f3ec] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#34251e]">
                  Hotel Logo (Left of Hotel Name on Slip)
                </p>
                <p className="text-[11px] text-[#958273]">
                  Optional square logo printed beside MOTEL DIVINE INTERNATIONAL.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white border border-[#d4c0a5] font-semibold text-[#34251e] hover:bg-[#f7f3ec] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {hotelLogoDataUrl ? 'Replace Logo' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleImageUpload(e, setHotelLogoDataUrl, 128)}
                    className="hidden"
                  />
                </label>
                {hotelLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setHotelLogoDataUrl('')}
                    className="p-1.5 rounded border border-[#b94a48]/40 text-[#b94a48] hover:bg-[#b94a48]/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {hotelLogoDataUrl && (
              <img
                src={hotelLogoDataUrl}
                alt="Hotel Logo"
                className="w-14 h-14 rounded border border-[#d4c0a5] bg-white p-1"
              />
            )}
          </div>

          {/* Payment QR Upload */}
          <div className="p-3.5 rounded-lg border border-[#d4c0a5] bg-[#f7f3ec] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#34251e]">Hotel Payment QR Code (Optional)</p>
                <p className="text-[11px] text-[#958273]">
                  Upload your hotel/UPI QR image — printed directly on the thermal slip.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white border border-[#d4c0a5] font-semibold text-[#34251e] hover:bg-[#f7f3ec] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {paymentQrDataUrl ? 'Replace QR' : 'Upload Payment QR'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleImageUpload(e, setPaymentQrDataUrl, 280)}
                    className="hidden"
                  />
                </label>
                {paymentQrDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPaymentQrDataUrl('')}
                    className="p-1.5 rounded border border-[#b94a48]/40 text-[#b94a48] hover:bg-[#b94a48]/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {paymentQrDataUrl && (
              <img
                src={paymentQrDataUrl}
                alt="Payment QR"
                className="w-24 h-24 rounded border border-[#d4c0a5] bg-white p-1"
              />
            )}
            <label className="flex items-center gap-2 pt-2 border-t border-[#d4c0a5]/70 text-[11px] font-bold text-[#34251e] cursor-pointer">
              <input
                type="checkbox"
                checked={applyMediaToAllDays}
                onChange={(e) => setApplyMediaToAllDays(e.target.checked)}
                className="accent-[#34251e]"
              />
              Apply Hotel Logo &amp; Payment QR to ALL days (Mon–Sun + Default) when saving
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#34251e]">
                Important Telephone Numbers (Printed on Slip)
              </label>
              <button
                type="button"
                onClick={() => setImportantContacts(DEFAULT_CONTACTS)}
                className="font-semibold text-[#1B7B47] hover:underline cursor-pointer"
              >
                Load Default Numbers
              </button>
            </div>
            <textarea
              rows={2}
              value={importantContacts}
              onChange={(e) => setImportantContacts(e.target.value)}
              className="w-full bg-white border border-[#d4c0a5] rounded-lg px-3 py-2 font-mono text-xs"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#34251e]">
                Combo Meals &amp; Bar Offers (Printed on Slip)
              </label>
              <button
                type="button"
                onClick={() => setMenuHighlights(SAMPLE_MENU_HIGHLIGHTS)}
                className="font-semibold text-[#1B7B47] hover:underline cursor-pointer"
              >
                Load Sample Saturday Offers
              </button>
            </div>
            <textarea
              rows={6}
              value={menuHighlights}
              onChange={(e) => setMenuHighlights(e.target.value)}
              className="w-full bg-white border border-[#d4c0a5] rounded-lg px-3 py-2 font-mono text-xs"
            />
            <p className="text-[10px] text-[#958273]">
              Write section titles in CAPS (e.g. <code>COMBO MEALS</code>) and items with price
              (e.g. <code>Shahi Paneer + 3 Roti | ₹185</code>).
            </p>
          </div>

          <div>
            <label className="block font-semibold text-[#34251e] mb-1">Terms &amp; Conditions</label>
            <textarea
              rows={3}
              value={termsAndConditions}
              onChange={(e) => setTermsAndConditions(e.target.value)}
              className="w-full bg-white border border-[#d4c0a5] rounded-lg px-3 py-2"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="text-[11px] text-[#958273] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {printDelayMinutes === 0
                ? 'Prints immediately on WhatsApp arrival'
                : `Prints ${printDelayMinutes} min after check-in`}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#34251e] hover:bg-[#49352a] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Offer...' : `Save ${DAY_LABELS[selectedDay]} Offer`}
            </button>
          </div>
        </form>

        {/* Live 80mm Thermal Receipt Preview */}
        <div className="lg:col-span-5 bg-[#f7f3ec] rounded-xl border border-[#d4c0a5] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#34251e] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#49352a]" />
              80mm Thermal Slip Preview
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                isActive ? 'bg-[#47785b]/15 text-[#47785b]' : 'bg-[#e8dcc8] text-[#958273]'
              }`}
            >
              {isActive ? 'Active' : 'Paused'}
            </span>
          </div>

          <div className="flex rounded-xl bg-[#efe8dc] p-1 border border-[#d4c0a5]/70">
            <button
              type="button"
              onClick={() => setPreviewTab('offer')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                previewTab === 'offer'
                  ? 'bg-[#34251e] text-white shadow-sm'
                  : 'text-[#5a4235] hover:text-[#34251e]'
              }`}
            >
              Welcome Offer Slip
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('room-query')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                previewTab === 'room-query'
                  ? 'bg-[#34251e] text-white shadow-sm'
                  : 'text-[#5a4235] hover:text-[#34251e]'
              }`}
            >
              Room Query Slip
            </button>
          </div>

          {previewTab === 'offer' ? (
            <div className="max-w-[310px] mx-auto bg-white border border-dashed border-slate-400 p-4 font-mono text-xs text-slate-900 shadow-sm space-y-2.5">
              <div className="min-h-[11cm] flex flex-col justify-between gap-2.5">
                <div className="border-2 border-slate-900 px-2 py-2 bg-slate-50 flex items-center gap-2.5">
                  {hotelLogoDataUrl && (
                    <img
                      src={hotelLogoDataUrl}
                      alt="Logo"
                      className="w-10 h-10 object-contain shrink-0 border border-slate-300 bg-white p-0.5"
                    />
                  )}
                  <div className={hotelLogoDataUrl ? 'text-left flex-1' : 'text-center flex-1'}>
                    <p className="text-sm font-extrabold tracking-wide leading-tight">
                      MOTEL DIVINE INTERNATIONAL
                    </p>
                    <p className="text-[10px] text-slate-600 mt-0.5">
                      We welcome you at Motel Divine International
                    </p>
                  </div>
                </div>

                <div className="space-y-1 text-[13px] border-b border-dashed border-slate-300 pb-2.5">
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold text-slate-700">Guest :</span>
                    <span className="text-[14px] font-extrabold text-slate-950">Mr. Shyam Kumar</span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold text-slate-700">Mobile :</span>
                    <span className="font-extrabold text-slate-950">+91 9876543210</span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold text-slate-700">Date :</span>
                    <span className="font-extrabold text-slate-950">
                      {new Date().toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold text-slate-700">Time :</span>
                    <span className="font-extrabold text-slate-950">
                      {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>

                {importantContacts.trim() && (
                  <div className="border border-slate-400 rounded px-2.5 py-2 bg-slate-50/80 space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-center border-b border-dashed border-slate-300 pb-1 text-slate-950">
                      IMPORTANT TELEPHONE NUMBERS
                    </p>
                    {importantContacts
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .map((line, i) => {
                        const c = parseContactLine(line);
                        return (
                          <div
                            key={i}
                            className="flex justify-between items-baseline gap-2 text-[12px] leading-snug"
                          >
                            <span className="font-extrabold text-slate-900">{c.label}</span>
                            <span className="font-extrabold text-slate-950 shrink-0">{c.value}</span>
                          </div>
                        );
                      })}
                  </div>
                )}

                <div className="border-2 border-slate-900 p-2.5 text-center space-y-1 bg-slate-50">
                  <p className="font-bold text-xs uppercase tracking-wide">{offerTitle}</p>
                  <p className="text-[11px]">{discountText}</p>
                  <div className="bg-slate-900 text-white py-1 px-2 text-xs font-extrabold tracking-widest mt-1">
                    {sampleCoupon}
                  </div>
                  <p className="text-[10px] text-slate-500">Valid: {validHours}</p>
                </div>

                {menuHighlights.trim() && (
                  <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                    {menuHighlights
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .map((line, i) => {
                        const parsed = parseMenuLine(line);
                        if (parsed.type === 'header') {
                          return (
                            <p
                              key={i}
                              className="text-[11px] font-extrabold uppercase tracking-wider text-center bg-slate-100 py-1 border-y border-slate-400 mt-1.5 text-slate-950"
                            >
                              {parsed.text}
                            </p>
                          );
                        }
                        return (
                          <div
                            key={i}
                            className="flex justify-between items-baseline gap-2 text-[12px] leading-snug"
                          >
                            <span className="font-extrabold text-slate-900">{parsed.left}</span>
                            <span className="font-extrabold text-slate-950 shrink-0">
                              {parsed.right}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                )}

                <div className="border-t border-dashed border-slate-300 pt-2 text-[10px] text-slate-600 text-center">
                  {termsAndConditions}
                </div>
              </div>

              {paymentQrDataUrl && (
                <div className="text-center space-y-1 pt-2 border-t border-dashed border-slate-300">
                  <img
                    src={paymentQrDataUrl}
                    alt="Hotel Payment QR"
                    className="w-28 h-28 mx-auto border border-slate-300 p-1"
                  />
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                    Scan to Pay
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-[310px] mx-auto bg-white border border-dashed border-slate-400 p-4 font-mono text-xs text-slate-900 shadow-sm space-y-3">
              <div className="border-2 border-slate-900 px-2 py-2 bg-slate-50 flex items-center gap-2.5">
                {hotelLogoDataUrl && (
                  <img
                    src={hotelLogoDataUrl}
                    alt="Logo"
                    className="w-10 h-10 object-contain shrink-0 border border-slate-300 bg-white p-0.5"
                  />
                )}
                <div className={hotelLogoDataUrl ? 'text-left flex-1' : 'text-center flex-1'}>
                  <p className="text-sm font-extrabold tracking-wide leading-tight">
                    MOTEL DIVINE INTERNATIONAL
                  </p>
                  <p className="text-[10px] text-slate-600 mt-0.5">
                    Room Service &amp; Guest Request Slip
                  </p>
                </div>
              </div>

              <div className="space-y-1 text-[13px] border-b border-dashed border-slate-300 pb-2.5">
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-slate-700">Room :</span>
                  <span className="text-[14px] font-extrabold text-slate-950">Room 204</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-slate-700">Guest :</span>
                  <span className="text-[14px] font-extrabold text-slate-950">Mr. Shyam Kumar</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-slate-700">Mobile :</span>
                  <span className="font-extrabold text-slate-950">+91 9876543210</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-slate-700">Date :</span>
                  <span className="font-extrabold text-slate-950">
                    {new Date().toLocaleDateString()}
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-slate-700">Time :</span>
                  <span className="font-extrabold text-slate-950">
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {importantContacts.trim() && (
                <div className="border border-slate-400 rounded px-2.5 py-2 bg-slate-50/80 space-y-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-center border-b border-dashed border-slate-300 pb-1 text-slate-950">
                    IMPORTANT TELEPHONE NUMBERS
                  </p>
                  {importantContacts
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((line, i) => {
                      const c = parseContactLine(line);
                      return (
                        <div
                          key={i}
                          className="flex justify-between items-baseline gap-2 text-[12px] leading-snug"
                        >
                          <span className="font-extrabold text-slate-900">{c.label}</span>
                          <span className="font-extrabold text-slate-950 shrink-0">{c.value}</span>
                        </div>
                      );
                    })}
                </div>
              )}

              <div className="border-2 border-slate-900 p-3 bg-slate-50 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 border-b border-dashed border-slate-300 pb-1">
                  Guest Query / Order (Room Service)
                </p>
                <p className="text-[13px] font-extrabold text-slate-950 leading-snug">
                  2 Shahi Paneer, 6 Butter Roti, 2 Mineral Water Bottles
                </p>
              </div>

              {paymentQrDataUrl && (
                <div className="text-center space-y-1 pt-2 border-t border-dashed border-slate-300">
                  <img
                    src={paymentQrDataUrl}
                    alt="Hotel Payment QR"
                    className="w-28 h-28 mx-auto border border-slate-300 p-1"
                  />
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                    Scan to Pay
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
