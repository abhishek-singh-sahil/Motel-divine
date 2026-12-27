import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, RefreshCw, Smartphone } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface ReceptionConfig {
  businessId: string;
  businessName: string;
  updatedAt: string;
}

export function ReceptionScanSettingsCard() {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ['reception-scan-config'],
    queryFn: () => apiFetch<{ config: ReceptionConfig }>('/api/reception-scan/config'),
  });

  const businessId = data?.config.businessId || 'Loading...';
  // Automatically adapts whenever the software goes live on any domain
  const scanUrl = `${window.location.origin}/hotmag-reception-scan`;

  const copyText = async (text: string, which: 'id' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'id') {
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 1800);
      } else {
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRegenerate = async () => {
    setRegenBusy(true);
    try {
      await apiFetch('/api/reception-scan/config/regenerate', { method: 'POST' });
      await refetch();
    } finally {
      setRegenBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="font-bold uppercase text-[#5c3d28] flex items-center gap-1.5">
          <Smartphone className="w-4 h-4 text-[#7c5333]" />
          Hotmag Reception Scan (Live Phone ID Capture)
        </div>
        <a
          href={scanUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#6f4e37] hover:bg-[#573c29] text-[#f8f1e7] font-bold shadow-xs"
        >
          <span>Hotmag reception scan</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-9 space-y-3">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 mb-1">
              Business ID (enter once on phone Settings for permanent login)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 font-mono text-sm font-extrabold tracking-widest text-slate-900">
                {businessId}
              </code>
              <button
                type="button"
                disabled={!data?.config.businessId}
                onClick={() => void copyText(businessId, 'id')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold cursor-pointer"
              >
                {copiedId ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy ID
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={regenBusy}
                onClick={() => void handleRegenerate()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-600 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${regenBusy ? 'animate-spin' : ''}`} />
                New ID
              </button>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-slate-500 mb-1">
              Phone Scanner Link (auto-updates with your live domain)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={scanUrl}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 font-mono text-[11px] font-semibold text-emerald-900 hover:underline break-all"
              >
                {scanUrl}
              </a>
              <button
                type="button"
                onClick={() => void copyText(scanUrl, 'url')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy Link
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            No AI or API key required. The phone shows a framed ID card mould, auto-crops the card
            and guest photo, and sends them straight to the Check-In page over WebSocket.
          </p>
        </div>

        <div className="md:col-span-3 flex flex-col items-center justify-center">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(scanUrl)}`}
            alt="Hotmag reception scan QR"
            className="w-28 h-28 rounded-lg border border-slate-200 p-1 bg-white"
          />
          <span className="text-[10px] text-slate-500 mt-1 font-semibold">
            Scan to open on phone
          </span>
        </div>
      </div>
    </div>
  );
}
