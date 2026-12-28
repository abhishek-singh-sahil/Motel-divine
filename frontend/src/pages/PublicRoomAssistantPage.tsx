import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiUrl } from '../services/apiClient';
import {
  BadgePercent,
  BedDouble,
  BookOpen,
  CheckCircle2,
  Loader2,
  Lock,
  Mic,
  MicOff,
  PartyPopper,
  Send,
  ShieldCheck,
  UtensilsCrossed,
  Wine,
} from 'lucide-react';

interface RoomMetaResponse {
  checkedIn: boolean;
  requiresPhoneVerification?: boolean;
  checkOutAt?: string | null;
  room: {
    id: string;
    roomNumber: string;
    categoryName: string;
    floorNo: number;
  };
}

export default function PublicRoomAssistantPage() {
  const { token } = useParams<{ token: string }>();

  const [meta, setMeta] = useState<RoomMetaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [verifyToken, setVerifyToken] = useState<string>(() =>
    token ? sessionStorage.getItem(`hotmag_room_verify_${token}`) || '' : '',
  );
  const [last4, setLast4] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [message, setMessage] = useState('');
  const [listening, setListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sentNotice, setSentNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef<any>(null);

  // Exact requested 2x3 quick grid:
  // Row 1: Food Menu | Mic (Speak to Order)
  // Row 2: Bar Menu  | Family Meals
  // Row 3: Room Offer | Party Offer
  // (And EMI Plans sits in the full-width slot below!)
  const emiLink = {
    label: 'EMI Plans',
    sub: 'Easy Monthly Plans',
    href: 'https://www.moteldivine.co.in/others',
    icon: BadgePercent,
  };

  // Scattered random-look repeating crest wallpaper (WhatsApp-style doodle BG)
  const crestWallpaperTiles = [
    { top: '3%', left: '4%', size: 42, rot: -18 },
    { top: '5%', left: '38%', size: 34, rot: 22 },
    { top: '4%', left: '72%', size: 44, rot: -10 },
    { top: '16%', left: '18%', size: 36, rot: 16 },
    { top: '17%', left: '56%', size: 40, rot: -26 },
    { top: '15%', left: '84%', size: 32, rot: 28 },
    { top: '29%', left: '6%', size: 38, rot: 12 },
    { top: '30%', left: '36%', size: 44, rot: -14 },
    { top: '31%', left: '70%', size: 36, rot: 24 },
    { top: '43%', left: '20%', size: 42, rot: -22 },
    { top: '45%', left: '54%', size: 34, rot: 15 },
    { top: '44%', left: '82%', size: 40, rot: -12 },
    { top: '57%', left: '5%', size: 34, rot: 26 },
    { top: '58%', left: '40%', size: 42, rot: -20 },
    { top: '59%', left: '72%', size: 38, rot: 14 },
    { top: '71%', left: '16%', size: 40, rot: -16 },
    { top: '72%', left: '54%', size: 44, rot: 20 },
    { top: '70%', left: '84%', size: 34, rot: -28 },
    { top: '84%', left: '7%', size: 42, rot: 18 },
    { top: '86%', left: '38%', size: 36, rot: -12 },
    { top: '85%', left: '70%', size: 40, rot: 24 },
  ];

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await fetch(apiUrl(`/api/channels/public/room/${encodeURIComponent(token || '')}`));
        if (!res.ok) throw new Error('Room QR not found');
        const json = (await res.json()) as RoomMetaResponse;
        if (active) {
          setMeta(json);
          if (!json.checkedIn && token) {
            sessionStorage.removeItem(`hotmag_room_verify_${token}`);
            setVerifyToken('');
          }
        }
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'Room QR not found');
      } finally {
        if (active) setLoading(false);
      }
    }
    if (token) void load();
    return () => {
      active = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, [token]);

  const handleVerifyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await fetch(apiUrl(`/api/channels/public/room/${encodeURIComponent(token)}/verify`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ last4: last4.trim() }),
      });
      const json = (await res.json()) as {
        verified?: boolean;
        verifyToken?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.verifyToken) {
        throw new Error(
          json.error?.message ||
            'Validation failed. Please check the last 4 digits of your booking phone.',
        );
      }
      sessionStorage.setItem(`hotmag_room_verify_${token}`, json.verifyToken);
      setVerifyToken(json.verifyToken);
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : 'Validation failed. Please check the last 4 digits of your booking phone.',
      );
    } finally {
      setVerifying(false);
    }
  };

  const sendQuery = async (text: string, inputType: 'preset' | 'voice' | 'typed' = 'typed') => {
    const trimmed = text.trim();
    if (!trimmed || !token) return;
    setSubmitting(true);
    setErrorMsg('');
    setSentNotice('');
    try {
      const res = await fetch(
        apiUrl(`/api/channels/public/room-query/${encodeURIComponent(token)}`),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: 'General',
            message: trimmed,
            inputType,
            verifyToken: verifyToken || undefined,
          }),
        },
      );
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        if (res.status === 401 && token) {
          sessionStorage.removeItem(`hotmag_room_verify_${token}`);
          setVerifyToken('');
        }
        throw new Error(json.error?.message || 'Could not send request. Please try again.');
      }
      setSentNotice('Sent to reception (General).');
      setMessage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoiceToggle = () => {
    setErrorMsg('');
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Voice input not supported on this browser. Please type below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setMessage(transcript);
        void sendQuery(transcript, 'voice');
      }
      setListening(false);
    };

    recognition.onerror = () => {
      setListening(false);
      setErrorMsg('Could not hear clearly. Please try again or type below.');
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white rounded-3xl p-8 border border-[#E2E8E4] text-center space-y-4">
          <div className="h-6 w-40 mx-auto bg-[#E8EFEA] rounded animate-pulse" />
          <div className="h-5 w-24 mx-auto bg-[#E8EFEA] rounded-full animate-pulse" />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
            <div className="h-24 bg-[#F1F5F2] rounded-2xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !meta) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white rounded-3xl p-8 border border-[#E2E8E4] text-center">
          <p className="text-base font-semibold text-[#1E293B]">QR Not Active</p>
          <p className="text-xs text-[#64748B] mt-1">{loadError || 'Please contact reception.'}</p>
        </div>
      </div>
    );
  }

  const roomBadge = `ROOM ${meta.room.roomNumber}`;
  const businessName = 'Motel Divine International';

  // GATE 1: Room not checked in yet
  if (!meta.checkedIn) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-start sm:items-center justify-center p-4 py-6">
        <div className="w-full max-w-sm bg-white rounded-[28px] border border-[#E2E8E4] shadow-sm p-7 text-center space-y-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1B7B47] uppercase">
            {businessName}
          </h1>
          <span className="inline-block px-3.5 py-1 rounded-full bg-[#D8F3E2] text-[#166534] text-xs font-bold uppercase">
            {roomBadge}
          </span>
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-bold text-[#111827]">Check-In Required</p>
            <p className="text-xs text-[#64748B]">
              This Room QR is currently locked. Please complete check-in at reception to activate
              room services.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // GATE 2: Last 4 digits of booking phone verification
  if (meta.requiresPhoneVerification && !verifyToken) {
    return (
      <div className="min-h-screen bg-[#F5F7F5] flex items-start sm:items-center justify-center p-4 py-6">
        <div className="w-full max-w-sm bg-white rounded-[28px] border border-[#E2E8E4] shadow-sm p-7 space-y-5">
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1B7B47] uppercase">
              {businessName}
            </h1>
            <span className="inline-block px-3.5 py-1 rounded-full bg-[#D8F3E2] text-[#166534] text-xs font-bold uppercase">
              {roomBadge}
            </span>
          </div>

          <div className="text-center space-y-1">
            <div className="w-10 h-10 mx-auto rounded-xl bg-[#ECFDF3] text-[#1B7B47] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-[#111827]">Verify Your Room</h2>
            <p className="text-xs text-[#64748B]">
              Enter the last 4 digits of the phone number used for your booking.
            </p>
          </div>

          <form onSubmit={handleVerifyPhone} className="space-y-3">
            <input
              type="tel"
              inputMode="numeric"
              maxLength={4}
              required
              pattern="\d{4}"
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="e.g. 4321"
              aria-label="Last 4 digits of phone number"
              className="w-full text-center text-xl font-bold tracking-[0.4em] bg-[#F8FAF9] border border-[#D1DDD6] rounded-2xl py-3 px-4 focus:outline-none focus:border-[#1B7B47]"
            />
            {verifyError && (
              <div className="text-center text-xs font-medium text-[#B91C1C] bg-[#FEE2E2] border border-[#FECACA] rounded-xl py-2 px-3">
                {verifyError}
              </div>
            )}
            <button
              type="submit"
              disabled={verifying || last4.length !== 4}
              className="w-full py-3 rounded-2xl bg-[#1B7B47] text-white text-sm font-bold hover:bg-[#156339] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {verifying ? 'Verifying...' : 'Verify & Open'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-[#DAD4CA] sm:bg-gradient-to-b sm:from-[#1f2c27] sm:via-[#17211d] sm:to-[#0f1714] flex items-center justify-center sm:p-4 overflow-hidden">
      <div className="relative h-full sm:h-[92dvh] sm:max-h-[790px] w-full sm:max-w-md bg-[#EFEAE2] sm:rounded-[32px] sm:border sm:border-white/20 shadow-2xl flex flex-col justify-between p-4 sm:p-5 overflow-hidden">
        {/* WhatsApp-style repeating Motel Divine crest doodle wallpaper */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden select-none"
        >
          {crestWallpaperTiles.map((t, idx) => (
            <img
              key={idx}
              src="/motel-divine-crest.png"
              alt=""
              className="absolute object-contain opacity-[0.065]"
              style={{
                top: t.top,
                left: t.left,
                width: `${t.size}px`,
                height: `${t.size}px`,
                transform: `rotate(${t.rot}deg)`,
              }}
            />
          ))}
        </div>

        {/* Header */}
        <div className="relative z-10 shrink-0 text-center space-y-1 pt-0.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/90 border border-[#d6cec0] shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[#00A884] animate-pulse" />
            <span className="text-[11px] font-extrabold tracking-wider text-[#075E54] uppercase">
              {roomBadge}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#111B21] uppercase truncate">
            {businessName}
          </h1>
          <p className="text-xs font-medium text-[#54656F]">
            Welcome! Explore our menu or speak/type a request below
          </p>
        </div>

        {/* 6 Centered Light Pastel Buttons (2x3 Grid):
            1. Food Menu   | 2. Speak to Order (Mic)
            3. Bar Menu    | 4. Family Meals
            5. Room Offer  | 6. Party Offer */}
        <div className="relative z-10 flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-2.5 py-3">
          {/* 1. Food Menu */}
          <a
            href={`${window.location.origin}/motelmenu`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-teal-200 bg-teal-50/95 hover:bg-teal-100/90 px-3 py-2.5 shadow-sm transition-all active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 border border-teal-300/80 text-teal-700">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-teal-900 truncate">Food Menu</div>
              <div className="text-[10px] font-semibold text-teal-700/80 truncate">Full Catalogue</div>
            </div>
          </a>

          {/* 2. Mic Button (Speak to Order) */}
          <button
            type="button"
            onClick={handleVoiceToggle}
            disabled={submitting}
            className={`flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border px-3 py-2.5 shadow-sm transition-all active:scale-[0.97] cursor-pointer ${
              listening
                ? 'bg-red-50/95 border-red-400 ring-2 ring-red-400/40'
                : 'bg-emerald-50/95 border-emerald-200 hover:bg-emerald-100/90'
            }`}
          >
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                listening
                  ? 'bg-red-100 border-red-300 text-red-600'
                  : 'bg-emerald-100 border-emerald-300/80 text-emerald-700'
              }`}
            >
              {listening ? (
                <MicOff className="w-5 h-5 animate-pulse" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0 w-full">
              <div
                className={`text-[13px] font-extrabold truncate ${
                  listening ? 'text-red-800' : 'text-emerald-900'
                }`}
              >
                {listening ? 'Listening...' : 'Speak to Order'}
              </div>
              <div
                className={`text-[10px] font-semibold truncate ${
                  listening ? 'text-red-600' : 'text-emerald-700/80'
                }`}
              >
                {listening ? 'Tap to stop' : 'Tap & Speak'}
              </div>
            </div>
          </button>

          {/* 3. Bar Menu */}
          <a
            href="https://www.moteldivine.co.in/bar"
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-violet-200 bg-violet-50/95 hover:bg-violet-100/90 px-3 py-2.5 shadow-sm transition-all active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 border border-violet-300/80 text-violet-700">
              <Wine className="w-5 h-5" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-violet-900 truncate">Bar Menu</div>
              <div className="text-[10px] font-semibold text-violet-700/80 truncate">Drinks &amp; Spirits</div>
            </div>
          </a>

          {/* 4. Family Meals */}
          <a
            href="https://www.moteldivine.co.in/food"
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-orange-200 bg-orange-50/95 hover:bg-orange-100/90 px-3 py-2.5 shadow-sm transition-all active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 border border-orange-300/80 text-orange-700">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-orange-900 truncate">Family Meals</div>
              <div className="text-[10px] font-semibold text-orange-700/80 truncate">Dining Menu</div>
            </div>
          </a>

          {/* 5. Room Offer */}
          <a
            href="https://www.moteldivine.co.in/rooms"
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50/95 hover:bg-amber-100/90 px-3 py-2.5 shadow-sm transition-all active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 border border-amber-300/80 text-amber-700">
              <BedDouble className="w-5 h-5" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-amber-900 truncate">Room Offer</div>
              <div className="text-[10px] font-semibold text-amber-700/80 truncate">Tariff &amp; Stay</div>
            </div>
          </a>

          {/* 6. Party Offer */}
          <a
            href="https://www.moteldivine.co.in/party"
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50/95 hover:bg-rose-100/90 px-3 py-2.5 shadow-sm transition-all active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 border border-rose-300/80 text-rose-700">
              <PartyPopper className="w-5 h-5" />
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-rose-900 truncate">Party Offer</div>
              <div className="text-[10px] font-semibold text-rose-700/80 truncate">Banquet Plans</div>
            </div>
          </a>
        </div>

        {/* Bottom Dock: EMI Plans + Exact WhatsApp Message Bar */}
        <div className="relative z-10 shrink-0 space-y-2.5">
          {(sentNotice || errorMsg) && (
            <div
              className={`flex items-center justify-center gap-1.5 text-[11px] font-semibold rounded-xl py-1.5 px-3 border ${
                sentNotice
                  ? 'text-[#166534] bg-[#DCFCE7] border-[#86EFAC]'
                  : 'text-[#B91C1C] bg-[#FEE2E2] border-[#FECACA]'
              }`}
            >
              {sentNotice && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{sentNotice || errorMsg}</span>
            </div>
          )}

          {/* EMI Plans Button (in the old Mic button slot) */}
          <a
            href={emiLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full rounded-2xl border border-sky-200 bg-sky-50/95 hover:bg-sky-100/90 px-4 py-2.5 shadow-sm transition-all active:scale-[0.98] flex items-center justify-center gap-2.5 text-center"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 border border-sky-300/80 text-sky-700">
              <BadgePercent className="w-5 h-5" />
            </div>
            <div className="text-center">
              <div className="text-[13px] font-extrabold text-sky-900 leading-tight">
                {emiLink.label}
              </div>
              <div className="text-[10px] font-semibold text-sky-700/80 leading-tight">
                {emiLink.sub}
              </div>
            </div>
          </a>

          {/* Exact WhatsApp Message Send Bar (Pill input + Circular green icon-only Send button) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuery(message, 'typed');
            }}
            className="flex items-end gap-2"
          >
            <div className="flex-1 rounded-full bg-white shadow-sm border border-[#d9d3c9] px-4 py-2 flex items-center">
              <textarea
                rows={1}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (message.trim() && !submitting) {
                      void sendQuery(message, 'typed');
                    }
                  }
                }}
                placeholder="Type a message..."
                className="w-full resize-none bg-transparent text-[14px] leading-6 text-[#111B21] placeholder-[#667781] focus:outline-none max-h-24"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !message.trim()}
              className="h-11 w-11 rounded-full bg-[#00A884] text-white flex items-center justify-center disabled:opacity-50 hover:bg-[#008f70] active:scale-95 transition-all shrink-0 shadow-md cursor-pointer"
              aria-label="Send message"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5 -ml-0.5" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
