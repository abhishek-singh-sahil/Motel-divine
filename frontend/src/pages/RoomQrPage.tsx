import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Copy,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';

interface RoomQrRow {
  id: string;
  roomNumber: string;
  floorNo: number;
  roomType: string;
  categoryName: string;
  qrToken: string;
}

export default function RoomQrPage() {
  const [modalRoom, setModalRoom] = useState<RoomQrRow | null>(null);
  const [rotating, setRotating] = useState(false);
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data, refetch } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => apiFetch<{ rooms: RoomQrRow[] }>('/api/admin/rooms'),
  });

  // Always auto-adapts to whichever live domain hosts the software
  const getRoomUrl = (token: string) => `${window.location.origin}/room/${token}`;
  const getQrImg = (token: string, size = 220) =>
    `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(getRoomUrl(token))}`;

  const printQrSticker = (room: RoomQrRow) => {
    const qrSrc = getQrImg(room.qrToken, 600);
    const origin = window.location.origin;
    const crestSrc = `${origin}/motel-divine-crest.png`;
    const wordmarkSrc = `${origin}/motel-divine-wordmark.png`;
    const hotmagSrc = `${origin}/hotmag-brand-dark.png`;
    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>&nbsp;</title>
  <style>
    @page {
      size: 4in 5.75in;
      margin: 0mm !important;
    }
    @media print {
      @page {
        size: 4in 5.75in;
        margin: 0mm !important;
      }
      html, body {
        width: 4in !important;
        height: 5.75in !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        background: #ffffff !important;
      }
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      width: 4in;
      height: 5.75in;
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .sheet {
      width: 3.92in;
      height: 5.67in;
      display: flex;
      flex-direction: column;
      border: 1.5px solid #090a0c;
      border-radius: 6px;
      background: #ffffff;
      overflow: hidden;
    }
    .qr-section {
      flex: 1;
      padding: 0.16in 0.16in 0.06in;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      background: #ffffff;
    }
    .qr-inner {
      width: 100%;
      flex: 1;
      border: 1.5px solid #c9a96e;
      outline: 1px solid #1e1b18;
      outline-offset: -5px;
      border-radius: 12px;
      padding: 0.16in 0.14in 0.12in;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      background: #ffffff;
    }
    .hotel-brand-row {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 0 4px;
    }
    .hotel-crest {
      height: 29px;
      width: 29px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .hotel-wordmark {
      height: 21px;
      max-width: 2.75in;
      width: auto;
      object-fit: contain;
      flex-shrink: 1;
    }
    .divider {
      width: 65%;
      height: 1px;
      background: linear-gradient(90deg, transparent, #c9a96e, transparent);
      margin: 5px auto 2px;
    }
    .room-title {
      font-size: 27px;
      font-weight: 900;
      letter-spacing: 0.02em;
      line-height: 1.05;
      color: #151412;
      margin: 0;
    }
    .qr-box {
      width: 2.55in;
      height: 2.55in;
      padding: 6px;
      border: 1.5px solid #c9a96e;
      border-radius: 10px;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qr-box img {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: contain;
    }
    .scan-line {
      font-size: 9.5px;
      font-weight: 700;
      color: #26201a;
      line-height: 1.25;
      white-space: nowrap;
      letter-spacing: 0.005em;
    }
    .sub-line {
      font-size: 8.3px;
      color: #776654;
      margin-top: 2px;
      white-space: nowrap;
    }
    .credit-bar {
      width: 100%;
      padding: 6px 4px 3px;
      text-align: center;
      background: #ffffff;
    }
    .credit-line {
      font-size: 8.4px;
      font-weight: 700;
      color: #2c241d;
      letter-spacing: 0.01em;
      line-height: 1.25;
      white-space: nowrap;
    }
    .branding-strip {
      height: 0.96in;
      width: 100%;
      background: #090a0c;
      border-top: 2.5px solid #c9a96e;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0.09in 0.26in;
    }
    .hotmag-full-logo {
      max-width: 100%;
      max-height: 0.7in;
      width: auto;
      height: auto;
      object-fit: contain;
      display: block;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="qr-section">
      <div class="qr-inner">
        <div style="width:100%;">
          <div class="hotel-brand-row">
            <img class="hotel-crest" src="${escapeHtml(crestSrc)}" alt="Motel Divine Crest" />
            <img class="hotel-wordmark" src="${escapeHtml(wordmarkSrc)}" alt="Motel Divine International" />
          </div>
          <div class="divider"></div>
          <div class="room-title">Room ${escapeHtml(room.roomNumber)}</div>
        </div>
        <div class="qr-box">
          <img id="qrImg" src="${escapeHtml(qrSrc)}" alt="Room ${escapeHtml(room.roomNumber)} QR" />
        </div>
        <div>
          <div class="scan-line">Scan for Room Service, Dining Menu &amp; Quick Help</div>
          <div class="sub-line">Protected by last 4 digits of checked-in phone number</div>
        </div>
      </div>
      <div class="credit-bar">
        <div class="credit-line">Hotel Management System developed by Abhishek Singh Sahil &bull; +91 6204635073</div>
      </div>
    </div>
    <div class="branding-strip">
      <img class="hotmag-full-logo" src="${escapeHtml(hotmagSrc)}" alt="HotMag Hospitality Automation" />
    </div>
  </div>
</body>
</html>`;

    // Temporarily clear parent title so Chrome never prints hotel title in fallback headers
    const originalTitle = document.title;
    const printWin = window.open('', '_blank', 'width=440,height=640');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();

      const firePopupPrint = () => {
        try {
          printWin.document.title = '';
          printWin.focus();
          printWin.print();
        } finally {
          window.setTimeout(() => {
            if (!printWin.closed) printWin.close();
          }, 1200);
        }
      };

      const imgs = Array.from(printWin.document.querySelectorAll('img'));
      let pending = imgs.length;
      let fired = false;
      const done = () => {
        pending -= 1;
        if (pending <= 0 && !fired) {
          fired = true;
          window.setTimeout(firePopupPrint, 180);
        }
      };
      if (pending === 0) {
        window.setTimeout(firePopupPrint, 180);
      } else {
        imgs.forEach((img) => {
          if (img.complete) done();
          else {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          }
        });
        window.setTimeout(() => {
          if (!fired) {
            fired = true;
            firePopupPrint();
          }
        }, 3500);
      }
      return;
    }

    // Fallback hidden iframe if browser blocks popups
    const existing = document.getElementById('qr-print-iframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'qr-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) return;

    document.title = '';
    doc.open();
    doc.write(html);
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        document.title = originalTitle;
        window.setTimeout(() => iframe.remove(), 1500);
      }
    };

    const imgs = Array.from(doc.querySelectorAll('img'));
    let pending = imgs.length;
    if (pending === 0) {
      window.setTimeout(triggerPrint, 120);
      return;
    }
    let fired = false;
    const done = () => {
      pending -= 1;
      if (pending <= 0 && !fired) {
        fired = true;
        window.setTimeout(triggerPrint, 150);
      }
    };
    imgs.forEach((img) => {
      if (img.complete) done();
      else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      }
    });
    window.setTimeout(() => {
      if (!fired) {
        fired = true;
        triggerPrint();
      }
    }, 3500);
  };

  const copyUrl = async (room: RoomQrRow) => {
    try {
      await navigator.clipboard.writeText(getRoomUrl(room.qrToken));
      setCopiedId(room.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const rotateToken = async (roomId: string) => {
    setRotating(true);
    try {
      const res = await apiFetch<{ room: RoomQrRow }>(`/api/channels/rooms/${roomId}/rotate-qr`, {
        method: 'POST',
      });
      setModalRoom(res.room);
      await refetch();
    } finally {
      setRotating(false);
    }
  };

  const filteredRooms = (data?.rooms ?? []).filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.roomNumber.toLowerCase().includes(q) ||
      r.roomType.toLowerCase().includes(q) ||
      r.categoryName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="w-full space-y-4 bg-[#f7f3ec] -m-1 p-3 rounded-2xl border border-[#d4c0a5]">
      {/* HotMag Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#49352a] text-[#f7f3ec] p-4 rounded-xl shadow-sm">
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
            <h1 className="text-base font-bold tracking-tight flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#e8dcc8]" />
              Rooms QR Assistant (HotMag)
            </h1>
            <p className="text-[11px] text-[#e8dcc8]/90">
              Domain auto-sync active: <span className="font-mono">{window.location.origin}/room/:token</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#958273] absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter room..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-[#f7f3ec] text-[#302720] border border-[#d4c0a5] text-xs focus:outline-none"
            />
          </div>
          <a
            href={`${window.location.origin}/motelmenu`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] font-bold"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Motel Menu
          </a>
        </div>
      </div>

      {/* Room QR Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2.5">
        {filteredRooms.map((r) => (
          <div
            key={r.id}
            className="bg-white rounded-xl border border-[#d4c0a5] hover:border-[#49352a] transition p-3 text-xs space-y-2 shadow-2xs"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-extrabold text-[#302720]">Room {r.roomNumber}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#e8dcc8] text-[#49352a] font-semibold">
                {r.roomType}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setModalRoom(r)}
              className="w-full aspect-square rounded-lg border border-[#e8dcc8] bg-[#f7f3ec] p-1.5 flex items-center justify-center hover:bg-[#e8dcc8]/50 cursor-pointer"
              title="Open QR card"
            >
              <img
                src={getQrImg(r.qrToken, 140)}
                alt={`Room ${r.roomNumber} QR`}
                className="w-full h-full object-contain rounded"
                loading="lazy"
              />
            </button>

            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => void copyUrl(r)}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] font-bold cursor-pointer"
              >
                {copiedId === r.id ? (
                  <>
                    <Check className="w-3 h-3 text-[#47785b]" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy
                  </>
                )}
              </button>
              <a
                href={getRoomUrl(r.qrToken)}
                target="_blank"
                rel="noreferrer"
                className="px-2 py-1 rounded-lg bg-[#49352a] text-[#f7f3ec] hover:bg-[#34251e]"
                title="Open Guest Assistant"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Printable QR Sticker Modal */}
      {modalRoom && (
        <div
          onClick={() => setModalRoom(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#f7f3ec] border-2 border-[#d4c0a5] rounded-2xl max-w-sm w-full p-5 space-y-3 text-xs shadow-2xl"
          >
            <div className="no-print flex justify-between items-center border-b border-[#d4c0a5] pb-2">
              <h3 className="font-extrabold text-sm text-[#302720]">
                Room {modalRoom.roomNumber} — Guest QR Card
              </h3>
              <button
                type="button"
                onClick={() => setModalRoom(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7c2d12] hover:bg-[#5c1d0c] text-white font-bold cursor-pointer"
              >
                Close <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-white rounded-xl border-2 border-[#090a0c] overflow-hidden shadow-md">
              <div className="p-2.5 pb-1.5">
                <div className="rounded-xl border border-[#c9a96e] ring-1 ring-[#1e1b18] ring-inset px-3 py-3 text-center space-y-1.5">
                  <div className="flex items-center justify-center gap-1.5">
                    <img
                      src="/motel-divine-crest.png"
                      alt="Motel Divine Crest"
                      className="w-7 h-7 object-contain shrink-0"
                    />
                    <img
                      src="/motel-divine-wordmark.png"
                      alt="Motel Divine International"
                      className="h-5 max-w-[235px] w-auto object-contain"
                    />
                  </div>
                  <div
                    className="h-px w-2/3 mx-auto"
                    style={{ background: 'linear-gradient(90deg, transparent, #c9a96e, transparent)' }}
                  />
                  <div className="text-2xl font-black text-[#151412] leading-tight">
                    Room {modalRoom.roomNumber}
                  </div>
                  <img
                    src={getQrImg(modalRoom.qrToken, 360)}
                    alt={`QR Room ${modalRoom.roomNumber}`}
                    className="w-52 h-52 mx-auto rounded-lg border border-[#c9a96e] p-1.5 bg-white"
                  />
                  <div className="text-[9.5px] font-bold text-[#26201a] whitespace-nowrap">
                    Scan for Room Service, Dining Menu &amp; Quick Help
                  </div>
                  <div className="text-[8.5px] text-[#776654] whitespace-nowrap">
                    Protected by last 4 digits of checked-in phone number
                  </div>
                </div>
                <div className="pt-1.5 text-center text-[8px] font-bold text-[#2c241d] whitespace-nowrap">
                  Hotel Management System developed by Abhishek Singh Sahil &bull; +91 6204635073
                </div>
              </div>
              <div
                className="border-t-2 border-[#c9a96e] px-5 py-2.5 flex items-center justify-center"
                style={{ minHeight: '72px', background: '#090a0c' }}
              >
                <img
                  src="/hotmag-brand-dark.png"
                  alt="HotMag Hospitality Automation"
                  className="max-h-14 w-auto max-w-full object-contain"
                />
              </div>
            </div>

            <div className="no-print p-2 rounded-lg bg-white border border-[#d4c0a5] font-mono text-[10px] break-all text-[#302720]">
              {getRoomUrl(modalRoom.qrToken)}
            </div>

            <div className="no-print grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => printQrSticker(modalRoom)}
                className="inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-[#49352a] hover:bg-[#34251e] text-[#f7f3ec] font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                type="button"
                disabled={rotating}
                onClick={() => void rotateToken(modalRoom.id)}
                className="inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] border border-[#958273]/40 font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
                {rotating ? '...' : 'Rotate'}
              </button>
              <a
                href={getRoomUrl(modalRoom.qrToken)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-[#47785b] text-white font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
