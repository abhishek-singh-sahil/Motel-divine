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

  const buildPrintDocument = (roomsToPrint: RoomQrRow[]) => {
    const origin = window.location.origin;
    const crestSrc = `${origin}/motel-divine-crest.png`;
    const wordmarkSrc = `${origin}/motel-divine-wordmark.png`;
    const hotmagSrc = `${origin}/hotmag-brand-dark.png`;
    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const isBatch = roomsToPrint.length > 1;
    const renderSticker = (room: RoomQrRow) => {
      const qrSrc = getQrImg(room.qrToken, 600);
      return `<div class="sheet">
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
          <img src="${escapeHtml(qrSrc)}" alt="Room ${escapeHtml(room.roomNumber)} QR" />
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
  </div>`;
    };

    if (isBatch) {
      const pages: RoomQrRow[][] = [];
      for (let i = 0; i < roomsToPrint.length; i += 4) {
        pages.push(roomsToPrint.slice(i, i + 4));
      }
      const a4PagesHtml = pages
        .map((chunk, pIdx) => {
          const breakClass = pIdx < pages.length - 1 ? 'a4-page page-break' : 'a4-page';
          const cellsHtml = [0, 1, 2, 3]
            .map((slotIdx) => {
              const room = chunk[slotIdx];
              if (!room) return '<div class="a4-cell a4-empty"></div>';
              return `<div class="a4-cell">${renderSticker(room)}</div>`;
            })
            .join('\n');
          return `<div class="${breakClass}">
  <div class="cut-line-h"></div>
  <div class="cut-line-v"></div>
  <div class="cut-scissors cut-s-top">&#9986;</div>
  <div class="cut-scissors cut-s-bottom">&#9986;</div>
  <div class="cut-scissors cut-s-left">&#9986;</div>
  <div class="cut-scissors cut-s-right">&#9986;</div>
  ${cellsHtml}
</div>`;
        })
        .join('\n');

      return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>&nbsp;</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 0mm !important;
    }
    @media print {
      @page {
        size: A4 portrait;
        margin: 0mm !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      .loading-bar { display: none !important; }
      .a4-page { margin: 0 !important; box-shadow: none !important; }
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #e5e7eb;
      font-family: "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
    }
    .a4-page {
      position: relative;
      width: 210mm;
      height: 297mm;
      margin: 0 auto 8px;
      display: grid;
      grid-template-columns: 105mm 105mm;
      grid-template-rows: 148.5mm 148.5mm;
      background: #ffffff;
      overflow: hidden;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.14);
    }
    .page-break {
      page-break-after: always;
      break-after: page;
    }
    .a4-cell {
      width: 105mm;
      height: 148.5mm;
      padding: 2mm;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: #ffffff;
    }
    .a4-empty {
      background: #ffffff;
    }
    /* Exact center dotted/dashed scissor cut lines */
    .cut-line-h {
      position: absolute;
      top: 148.5mm;
      left: 0;
      right: 0;
      height: 0;
      border-top: 1.5px dashed #475569;
      z-index: 20;
      pointer-events: none;
    }
    .cut-line-v {
      position: absolute;
      left: 105mm;
      top: 0;
      bottom: 0;
      width: 0;
      border-left: 1.5px dashed #475569;
      z-index: 20;
      pointer-events: none;
    }
    .cut-scissors {
      position: absolute;
      z-index: 21;
      font-size: 11px;
      line-height: 1;
      color: #334155;
      background: #ffffff;
      padding: 0 1px;
      pointer-events: none;
    }
    .cut-s-top { top: 0.4mm; left: 105mm; transform: translateX(-50%) rotate(90deg); }
    .cut-s-bottom { bottom: 0.4mm; left: 105mm; transform: translateX(-50%) rotate(-90deg); }
    .cut-s-left { left: 0.4mm; top: 148.5mm; transform: translateY(-50%); }
    .cut-s-right { right: 0.4mm; top: 148.5mm; transform: translateY(-50%) scaleX(-1); }

    /* Edge-to-edge sticker scaled perfectly for 101mm x 144.5mm quarter-A4 cell */
    .sheet {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      border: 1.4px solid #090a0c;
      border-radius: 5px;
      background: #ffffff;
      overflow: hidden;
    }
    .qr-section {
      flex: 1;
      padding: 3.4mm 3.4mm 1.4mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      background: #ffffff;
      min-height: 0;
    }
    .qr-inner {
      width: 100%;
      flex: 1;
      min-height: 0;
      border: 1.4px solid #c9a96e;
      outline: 1px solid #1e1b18;
      outline-offset: -4px;
      border-radius: 10px;
      padding: 3.5mm 3mm 2.8mm;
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
      gap: 6px;
      padding: 0 2px;
    }
    .hotel-crest {
      height: 7.4mm;
      width: 7.4mm;
      object-fit: contain;
      flex-shrink: 0;
    }
    .hotel-wordmark {
      height: 5.4mm;
      max-width: 70mm;
      width: auto;
      object-fit: contain;
      flex-shrink: 1;
    }
    .divider {
      width: 65%;
      height: 1px;
      background: linear-gradient(90deg, transparent, #c9a96e, transparent);
      margin: 1.3mm auto 0.6mm;
    }
    .room-title {
      font-size: 26px;
      font-weight: 900;
      letter-spacing: 0.02em;
      line-height: 1.04;
      color: #151412;
      margin: 0;
    }
    .qr-box {
      width: 64mm;
      height: 64mm;
      padding: 1.5mm;
      border: 1.4px solid #c9a96e;
      border-radius: 8px;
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
      font-size: 9.2px;
      font-weight: 700;
      color: #26201a;
      line-height: 1.2;
      white-space: nowrap;
      letter-spacing: 0.004em;
    }
    .sub-line {
      font-size: 8px;
      color: #776654;
      margin-top: 0.6mm;
      white-space: nowrap;
    }
    .credit-bar {
      width: 100%;
      padding: 1.5mm 1mm 0.8mm;
      text-align: center;
      background: #ffffff;
    }
    .credit-line {
      font-size: 8.1px;
      font-weight: 700;
      color: #2c241d;
      letter-spacing: 0.008em;
      line-height: 1.2;
      white-space: nowrap;
    }
    .branding-strip {
      height: 24mm;
      width: 100%;
      background: #090a0c;
      border-top: 2.2px solid #c9a96e;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2.2mm 6mm;
      flex-shrink: 0;
    }
    .hotmag-full-logo {
      max-width: 100%;
      max-height: 17.5mm;
      width: auto;
      height: auto;
      object-fit: contain;
      display: block;
    }
    .loading-bar {
      position: fixed;
      top: 10px;
      right: 10px;
      background: #090a0c;
      color: #f3e6cb;
      border: 1px solid #c9a96e;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      font-weight: 700;
      z-index: 999;
    }
  </style>
</head>
<body>
  <div id="loadingBar" class="loading-bar">Preparing ${roomsToPrint.length} QR stickers (${pages.length} A4 sheet(s), 4 per sheet)...</div>
  ${a4PagesHtml}
</body>
</html>`;
    }

    const sheetsHtml = roomsToPrint
      .map((room, idx) => {
        const breakClass = idx < roomsToPrint.length - 1 ? 'page-wrap page-break' : 'page-wrap';
        return `<div class="${breakClass}">
  ${renderSticker(room)}
</div>`;
      })
      .join('\n');

    return `<!doctype html>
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
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      .loading-bar { display: none !important; }
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #f3f0ea;
      font-family: "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
    }
    .page-wrap {
      width: 4in;
      height: 5.75in;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
      overflow: hidden;
    }
    .page-break {
      page-break-after: always;
      break-after: page;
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
    .loading-bar {
      position: fixed;
      top: 10px;
      right: 10px;
      background: #090a0c;
      color: #f3e6cb;
      border: 1px solid #c9a96e;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      font-weight: 700;
      z-index: 999;
    }
  </style>
</head>
<body>
  <div id="loadingBar" class="loading-bar">Preparing ${roomsToPrint.length} QR sticker(s)...</div>
  ${sheetsHtml}
</body>
</html>`;
  };

  const openPrintStickers = (roomsToPrint: RoomQrRow[]) => {
    if (!roomsToPrint.length) return;
    const html = buildPrintDocument(roomsToPrint);
    const originalTitle = document.title;
    const printWin = window.open('', '_blank', 'width=480,height=700');

    const attachAndFire = (win: Window, doc: Document, isPopup: boolean) => {
      let fired = false;
      const fire = () => {
        if (fired) return;
        fired = true;
        const bar = doc.getElementById('loadingBar');
        if (bar) bar.remove();
        try {
          doc.title = '';
          if (!isPopup) document.title = '';
          win.focus();
          win.print();
        } finally {
          if (!isPopup) document.title = originalTitle;
          if (isPopup) {
            window.setTimeout(() => {
              if (!win.closed && roomsToPrint.length === 1) win.close();
            }, 1500);
          }
        }
      };

      const imgs = Array.from(doc.querySelectorAll('img'));
      let pending = imgs.length;
      if (pending === 0) {
        window.setTimeout(fire, 180);
        return;
      }
      const done = () => {
        pending -= 1;
        const bar = doc.getElementById('loadingBar');
        if (bar && pending > 0) {
          bar.textContent = `Loading QR images (${imgs.length - pending}/${imgs.length})...`;
        }
        if (pending <= 0) {
          window.setTimeout(fire, 250);
        }
      };
      imgs.forEach((img) => {
        if (img.complete) done();
        else {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        }
      });
      // Safety fallback timeout (longer for multi-room batches)
      window.setTimeout(fire, Math.max(4000, roomsToPrint.length * 350));
    };

    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      attachAndFire(printWin, printWin.document, true);
      return;
    }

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
    doc.open();
    doc.write(html);
    doc.close();
    attachAndFire(iframe.contentWindow, doc, false);
  };

  const printQrSticker = (room: RoomQrRow) => openPrintStickers([room]);
  const printAllQrStickers = () => openPrintStickers(data?.rooms ?? []);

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
          <button
            type="button"
            onClick={printAllQrStickers}
            disabled={!data?.rooms?.length}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c9a96e] hover:bg-[#b89555] disabled:opacity-50 text-[#151412] font-extrabold cursor-pointer shadow-xs"
            title="Print all rooms QR stickers together in one PDF (1 sticker per page)"
          >
            <Printer className="w-3.5 h-3.5" /> Print All QRs ({data?.rooms?.length ?? 0})
          </button>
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
