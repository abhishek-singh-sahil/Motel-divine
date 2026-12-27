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

            <div className="print-card bg-white rounded-xl border-2 border-[#49352a] p-4 text-center space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#958273]">
                Motel Divine International
              </div>
              <div className="text-lg font-extrabold text-[#34251e]">
                Room {modalRoom.roomNumber}
              </div>
              <img
                src={getQrImg(modalRoom.qrToken, 240)}
                alt={`QR Room ${modalRoom.roomNumber}`}
                className="w-48 h-48 mx-auto rounded-lg border border-[#e8dcc8] p-1"
              />
              <div className="text-[11px] font-semibold text-[#49352a]">
                Scan for Room Service, Dining Menu &amp; Quick Help
              </div>
              <div className="text-[9px] text-[#958273]">
                Protected by last 4 digits of checked-in phone number
              </div>
            </div>

            <div className="no-print p-2 rounded-lg bg-white border border-[#d4c0a5] font-mono text-[10px] break-all text-[#302720]">
              {getRoomUrl(modalRoom.qrToken)}
            </div>

            <div className="no-print grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => window.print()}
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
