import { useState } from 'react';
import { Check, Copy, ExternalLink, FileText, Loader2, Share2, User, X } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface ShareLinkResult {
  portalCode: string;
  portalPath: string;
  voucherPath?: string;
  bvSlug?: string;
  guestName: string;
  phone: string;
}

export default function GuestPortalShareButton({
  kind,
  targetId,
  label,
  className,
}: {
  kind: 'booking' | 'hall' | 'customer';
  targetId: string;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ShareLinkResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<'portal' | 'voucher' | null>(null);
  const [errMsg, setErrMsg] = useState('');

  const handleOpen = async () => {
    setBusy(true);
    setErrMsg('');
    try {
      const endpoint =
        kind === 'booking'
          ? `/api/guest-portal/staff/ensure/booking/${encodeURIComponent(targetId)}`
          : kind === 'hall'
            ? `/api/guest-portal/staff/ensure/hall/${encodeURIComponent(targetId)}`
            : `/api/guest-portal/staff/ensure/customer/${encodeURIComponent(targetId)}`;
      const res = await apiFetch<ShareLinkResult>(endpoint, { method: 'POST' });
      setResult(res);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create guest link.');
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (url: string, key: 'portal' | 'voucher') => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  const buildWaUrl = (phone: string, text: string) => {
    const digits = phone.replace(/\D/g, '');
    const norm = digits.length === 10 ? `91${digits}` : digits;
    if (norm.length >= 10) {
      return `https://wa.me/${norm}?text=${encodeURIComponent(text)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const portalUrl = result ? `${origin}${result.portalPath}` : '';
  const voucherUrl = result?.voucherPath ? `${origin}${result.voucherPath}` : '';

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleOpen()}
        className={
          className ||
          'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#d4c0a5] bg-[#f7f3ec] hover:bg-[#e8dcc8] text-[#34251e] font-semibold text-xs cursor-pointer disabled:opacity-60'
        }
        title="Open or share guest portal & booking voucher link"
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
        <span>{label || (kind === 'customer' ? 'Guest Link' : 'Voucher / Guest Link')}</span>
      </button>

      {errMsg && !result && (
        <span className="text-[11px] font-semibold text-rose-600 ml-1">{errMsg}</span>
      )}

      {result && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => setResult(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#d4c0a5] bg-[#fffdfa] shadow-2xl overflow-hidden text-[#1e1915]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#34251e] text-[#f7f3ec] px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold">Share Guest Portal &amp; Voucher</div>
                <div className="text-[11px] text-[#e8dcc8]">
                  {result.guestName} {result.phone ? `· ${result.phone}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              {voucherUrl && (
                <div className="rounded-xl border border-[#e5ddd0] bg-[#faf7f2] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#34251e]">
                      <FileText className="w-3.5 h-3.5 text-[#7a4e2d]" />
                      Booking Voucher ({result.bvSlug?.toUpperCase()})
                    </span>
                    <a
                      href={voucherUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#1f4d36] hover:underline"
                    >
                      Open <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="font-mono text-[11px] bg-white border border-[#e5ddd0] rounded-lg px-2.5 py-1.5 break-all text-[#4e453d]">
                    {voucherUrl}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText(voucherUrl, 'voucher')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d4c0a5] bg-white hover:bg-[#f7f3ec] font-semibold cursor-pointer"
                    >
                      {copiedKey === 'voucher' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy Voucher Link
                        </>
                      )}
                    </button>
                    <a
                      href={buildWaUrl(
                        result.phone,
                        `Namaste ${result.guestName},\nHere is your Motel Divine International Booking Voucher (${result.bvSlug?.toUpperCase()}):\n${voucherUrl}\n\nYour lifetime Guest Profile & Live Bills:\n${portalUrl}`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1f4d36] hover:bg-[#193f2c] text-white font-semibold"
                    >
                      Send on WhatsApp
                    </a>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[#e5ddd0] bg-[#faf7f2] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#34251e]">
                    <User className="w-3.5 h-3.5 text-[#7a4e2d]" />
                    Lifetime Guest ERP Profile
                  </span>
                  <a
                    href={portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#1f4d36] hover:underline"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="font-mono text-[11px] bg-white border border-[#e5ddd0] rounded-lg px-2.5 py-1.5 break-all text-[#4e453d]">
                  {portalUrl}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(portalUrl, 'portal')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d4c0a5] bg-white hover:bg-[#f7f3ec] font-semibold cursor-pointer"
                  >
                    {copiedKey === 'portal' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Profile Link
                      </>
                    )}
                  </button>
                  <a
                    href={buildWaUrl(
                      result.phone,
                      `Namaste ${result.guestName},\nAccess your lifetime Motel Divine International Guest Portal (all booking vouchers, live bills & balance):\n${portalUrl}`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#34251e] hover:bg-[#49352a] text-white font-semibold"
                  >
                    WhatsApp Profile
                  </a>
                </div>
              </div>
              <p className="text-[10px] text-[#8a7e72]">
                Private randomized link — never exposes phone numbers in the URL or raw ID card images.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
