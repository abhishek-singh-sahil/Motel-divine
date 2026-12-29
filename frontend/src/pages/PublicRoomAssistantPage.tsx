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

interface RippleItem {
  id: number;
  x: number;
  y: number;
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
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [ripples, setRipples] = useState<Record<string, RippleItem | undefined>>({});
  const recognitionRef = useRef<any>(null);

  const triggerTapAnimation = (key: string, e: React.MouseEvent<HTMLElement>, onAfter?: () => void) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const id = Date.now() + Math.random();
    setActiveKey(key);
    setRipples((prev) => ({ ...prev, [key]: { id, x, y } }));
    window.setTimeout(() => {
      setActiveKey((cur) => (cur === key ? null : cur));
    }, 240);
    window.setTimeout(() => {
      setRipples((prev) => (prev[key]?.id === id ? { ...prev, [key]: undefined } : prev));
    }, 520);
    if (onAfter) {
      window.setTimeout(onAfter, 210);
    }
  };

  const openExternalWithAnim = (key: string, href: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    triggerTapAnimation(key, e, () => {
      window.open(href, '_blank', 'noopener,noreferrer');
    });
  };

  // Scattered random-look repeating crest wallpaper (WhatsApp-style doodle BG)
  const crestWallpaperTiles = [
    { top: '2%', left: '3%', size: 46, rot: -22 },
    { top: '4%', left: '28%', size: 36, rot: 26 },
    { top: '3%', left: '56%', size: 42, rot: -14 },
    { top: '5%', left: '81%', size: 48, rot: 18 },
    { top: '14%', left: '14%', size: 38, rot: 19 },
    { top: '16%', left: '44%', size: 48, rot: -28 },
    { top: '15%', left: '72%', size: 35, rot: 31 },
    { top: '26%', left: '4%', size: 42, rot: 14 },
    { top: '28%', left: '31%', size: 36, rot: -19 },
    { top: '27%', left: '61%', size: 46, rot: 22 },
    { top: '29%', left: '86%', size: 38, rot: -25 },
    { top: '39%', left: '17%', size: 48, rot: -16 },
    { top: '41%', left: '48%', size: 38, rot: 27 },
    { top: '40%', left: '77%', size: 42, rot: -12 },
    { top: '51%', left: '5%', size: 36, rot: 30 },
    { top: '52%', left: '34%', size: 46, rot: -24 },
    { top: '53%', left: '64%', size: 38, rot: 16 },
    { top: '52%', left: '88%', size: 42, rot: -32 },
    { top: '64%', left: '15%', size: 44, rot: 18 },
    { top: '65%', left: '46%', size: 36, rot: -21 },
    { top: '66%', left: '76%', size: 46, rot: 24 },
    { top: '76%', left: '4%', size: 40, rot: -18 },
    { top: '78%', left: '33%', size: 48, rot: 15 },
    { top: '77%', left: '63%', size: 36, rot: -29 },
    { top: '87%', left: '18%', size: 44, rot: 25 },
    { top: '88%', left: '52%', size: 42, rot: -15 },
    { top: '87%', left: '82%', size: 40, rot: 20 },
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

  const renderRipple = (key: string, colorClass = 'bg-black/15') => {
    const r = ripples[key];
    if (!r) return null;
    return (
      <span
        key={r.id}
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-full ${colorClass}`}
        style={{
          left: r.x,
          top: r.y,
          width: 24,
          height: 24,
          marginLeft: -12,
          marginTop: -12,
          animation: 'hotmagRipple 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
        }}
      />
    );
  };

  return (
    <div className="h-[100dvh] w-full bg-[#DAD4CA] sm:bg-gradient-to-b sm:from-[#1f2c27] sm:via-[#17211d] sm:to-[#0f1714] flex items-center justify-center sm:p-4 overflow-hidden">
      <style>{`
        @keyframes hotmagRipple {
          0% { transform: scale(0.4); opacity: 0.75; }
          100% { transform: scale(14); opacity: 0; }
        }
        .hotmag-tap-card {
          transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 200ms ease, filter 200ms ease;
        }
        .hotmag-tap-card:hover {
          transform: translateY(-1.5px);
        }
        .hotmag-tap-card:active,
        .hotmag-tap-card.is-pressed {
          transform: scale(0.92) !important;
          filter: brightness(0.96);
        }
      `}</style>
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
              className="absolute object-contain opacity-[0.17]"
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
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/95 border border-[#d6cec0] shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[#25D366] animate-pulse" />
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
            onClick={(e) => openExternalWithAnim('food-menu', `${window.location.origin}/motelmenu`, e)}
            className={`hotmag-tap-card relative overflow-hidden flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-teal-200 bg-teal-50/95 hover:bg-teal-100/95 px-3 py-2.5 shadow-sm select-none ${
              activeKey === 'food-menu' ? 'is-pressed ring-2 ring-teal-400/70' : ''
            }`}
          >
            {renderRipple('food-menu', 'bg-teal-500/25')}
            <div className="relative z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 border border-teal-300/80 text-teal-700">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="relative z-10 min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-teal-900 truncate">Food Menu</div>
              <div className="text-[10px] font-semibold text-teal-700/80 truncate">Full Catalogue</div>
            </div>
          </a>

          {/* 2. Mic Button (Speak to Order) */}
          <button
            type="button"
            onClick={(e) => {
              triggerTapAnimation('mic', e);
              handleVoiceToggle();
            }}
            disabled={submitting}
            className={`hotmag-tap-card relative overflow-hidden flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border px-3 py-2.5 shadow-sm cursor-pointer select-none ${
              listening
                ? 'bg-red-50/95 border-red-400 ring-2 ring-red-400/40'
                : 'bg-emerald-50/95 border-emerald-200 hover:bg-emerald-100/95'
            } ${activeKey === 'mic' ? 'is-pressed ring-2 ring-emerald-400/70' : ''}`}
          >
            {renderRipple('mic', listening ? 'bg-red-500/25' : 'bg-emerald-500/25')}
            <div
              className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-xl border ${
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
            <div className="relative z-10 min-w-0 w-full">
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
            onClick={(e) => openExternalWithAnim('bar-menu', 'https://www.moteldivine.co.in/bar', e)}
            className={`hotmag-tap-card relative overflow-hidden flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-violet-200 bg-violet-50/95 hover:bg-violet-100/95 px-3 py-2.5 shadow-sm select-none ${
              activeKey === 'bar-menu' ? 'is-pressed ring-2 ring-violet-400/70' : ''
            }`}
          >
            {renderRipple('bar-menu', 'bg-violet-500/25')}
            <div className="relative z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 border border-violet-300/80 text-violet-700">
              <Wine className="w-5 h-5" />
            </div>
            <div className="relative z-10 min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-violet-900 truncate">Bar Menu</div>
              <div className="text-[10px] font-semibold text-violet-700/80 truncate">Drinks &amp; Spirits</div>
            </div>
          </a>

          {/* 4. Family Meals */}
          <a
            href="https://www.moteldivine.co.in/food"
            onClick={(e) => openExternalWithAnim('family-meals', 'https://www.moteldivine.co.in/food', e)}
            className={`hotmag-tap-card relative overflow-hidden flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-orange-200 bg-orange-50/95 hover:bg-orange-100/95 px-3 py-2.5 shadow-sm select-none ${
              activeKey === 'family-meals' ? 'is-pressed ring-2 ring-orange-400/70' : ''
            }`}
          >
            {renderRipple('family-meals', 'bg-orange-500/25')}
            <div className="relative z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 border border-orange-300/80 text-orange-700">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div className="relative z-10 min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-orange-900 truncate">Family Meals</div>
              <div className="text-[10px] font-semibold text-orange-700/80 truncate">Dining Menu</div>
            </div>
          </a>

          {/* 5. Room Offer */}
          <a
            href="https://www.moteldivine.co.in/rooms"
            onClick={(e) => openExternalWithAnim('room-offer', 'https://www.moteldivine.co.in/rooms', e)}
            className={`hotmag-tap-card relative overflow-hidden flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50/95 hover:bg-amber-100/95 px-3 py-2.5 shadow-sm select-none ${
              activeKey === 'room-offer' ? 'is-pressed ring-2 ring-amber-400/70' : ''
            }`}
          >
            {renderRipple('room-offer', 'bg-amber-500/25')}
            <div className="relative z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 border border-amber-300/80 text-amber-700">
              <BedDouble className="w-5 h-5" />
            </div>
            <div className="relative z-10 min-w-0 w-full">
              <div className="text-[13px] font-extrabold text-amber-900 truncate">Room Offer</div>
              <div className="text-[10px] font-semibold text-amber-700/80 truncate">Tariff &amp; Stay</div>
            </div>
          </a>

          {/* 6. Party Offer */}
          <a
            href="https://www.moteldivine.co.in/party"
            onClick={(e) => openExternalWithAnim('party-offer', 'https://www.moteldivine.co.in/party', e)}
            className={`hotmag-tap-card relative overflow-hidden flex flex-col items-center justify-center text-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50/95 hover:bg-rose-100/95 px-3 py-2.5 shadow-sm select-none ${
              activeKey === 'party-offer' ? 'is-pressed ring-2 ring-rose-400/70' : ''
            }`}
          >
            {renderRipple('party-offer', 'bg-rose-500/25')}
            <div className="relative z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 border border-rose-300/80 text-rose-700">
              <PartyPopper className="w-5 h-5" />
            </div>
            <div className="relative z-10 min-w-0 w-full">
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
            href="https://www.moteldivine.co.in/others"
            onClick={(e) => openExternalWithAnim('emi-plans', 'https://www.moteldivine.co.in/others', e)}
            className={`hotmag-tap-card relative overflow-hidden w-full rounded-2xl border border-sky-200 bg-sky-50/95 hover:bg-sky-100/95 px-4 py-2.5 shadow-sm flex items-center justify-center gap-2.5 text-center select-none ${
              activeKey === 'emi-plans' ? 'is-pressed ring-2 ring-sky-400/70' : ''
            }`}
          >
            {renderRipple('emi-plans', 'bg-sky-500/25')}
            <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 border border-sky-300/80 text-sky-700">
              <BadgePercent className="w-5 h-5" />
            </div>
            <div className="relative z-10 text-center">
              <div className="text-[13px] font-extrabold text-sky-900 leading-tight">
                EMI Plans
              </div>
              <div className="text-[10px] font-semibold text-sky-700/80 leading-tight">
                Easy Monthly Plans
              </div>
            </div>
          </a>

          {/* Exact WhatsApp Message Send Bar (matching user screenshot: dark pill input + vibrant #25D366 circular button with notched black send arrow) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuery(message, 'typed');
            }}
            className="flex items-center gap-2"
          >
            <div className="flex-1 rounded-full bg-[#202C33] shadow-md px-5 py-2.5 flex items-center min-h-[48px] transition-shadow focus-within:ring-1 focus-within:ring-[#25D366]/45">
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
                className="wa-no-outline w-full resize-none bg-transparent border-0 text-[15px] leading-6 text-[#E9EDEF] placeholder-[#8696A0] focus:outline-none focus:ring-0 max-h-24"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !message.trim()}
              onClick={(e) => triggerTapAnimation('wa-send', e)}
              className={`hotmag-tap-card relative overflow-hidden h-12 w-12 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] disabled:opacity-55 flex items-center justify-center shrink-0 shadow-md cursor-pointer select-none ${
                activeKey === 'wa-send' ? 'is-pressed' : ''
              }`}
              aria-label="Send message"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#0B141A]" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 text-[#0B141A] translate-x-[1px]"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
