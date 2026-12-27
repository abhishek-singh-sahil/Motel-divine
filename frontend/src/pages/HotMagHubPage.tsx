import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BellRing,
  CalendarCheck2,
  Clock,
  KeyRound,
  MessageSquare,
  Printer,
  Radio,
  UtensilsCrossed,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { useAuth } from '../hooks/useAuth';

type HubTab = 'whatsapp' | 'scheduled' | 'resavenue' | 'food' | 'room-query';

interface CustomerLogRow {
  id: string;
  name: string;
  phone: string;
  source: string;
  lastMessage: string;
  messages: { text: string; timestamp: string }[];
  messageCount: number;
  hasUnreadMessage: boolean;
  couponCode: string;
  offerTitle: string;
  bookingId: string | null;
  bookedRoomName: string | null;
  bookingCheckedOut: boolean;
  checkInTime: string;
  lastMessageAt: string;
}

export default function HotMagHubPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { socket } = useAuth();
  const [tab, setTab] = useState<HubTab>('whatsapp');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [openMsgLogId, setOpenMsgLogId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3000);
  };

  const speak = (text: string) => {
    if (!voiceEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  };

  useEffect(() => {
    if (!socket) return;
    const onLog = (payload: { name?: string }) => {
      speak(`New WhatsApp message from ${payload?.name || 'Guest'}`);
      void queryClient.invalidateQueries({ queryKey: ['hub-cust-logs'] });
    };
    const onRes = (data: { log?: { guestName?: string; channel?: string } }) => {
      speak(`New ${data.log?.channel || 'ResAvenue'} booking from ${data.log?.guestName || 'Guest'}`);
      void queryClient.invalidateQueries({ queryKey: ['hub-res'] });
    };
    const onQuery = (q: { roomNumber?: string; category?: string }) => {
      speak(`New room query from Room ${q.roomNumber} for ${q.category}`);
      void queryClient.invalidateQueries({ queryKey: ['hub-queries'] });
    };
    const onFood = (o: { platform?: string }) => {
      speak(`New food order from ${o.platform || 'Online'}`);
      void queryClient.invalidateQueries({ queryKey: ['hub-food'] });
    };
    socket.on('log:created', onLog);
    socket.on('log:updated', () => void queryClient.invalidateQueries({ queryKey: ['hub-cust-logs'] }));
    socket.on('resavenue:booking', onRes);
    socket.on('room:query', onQuery);
    socket.on('room:query-updated', () => void queryClient.invalidateQueries({ queryKey: ['hub-queries'] }));
    socket.on('food:order', onFood);
    return () => {
      socket.off('log:created', onLog);
      socket.off('log:updated');
      socket.off('resavenue:booking', onRes);
      socket.off('room:query', onQuery);
      socket.off('room:query-updated');
      socket.off('food:order', onFood);
    };
  }, [socket, queryClient, voiceEnabled]);

  const { data: custLogsData, refetch: refetchLogs } = useQuery({
    queryKey: ['hub-cust-logs'],
    queryFn: () => apiFetch<{ logs: CustomerLogRow[] }>('/api/channels/customer-logs'),
  });
  const { data: schedData } = useQuery({
    queryKey: ['hub-scheduled'],
    queryFn: () =>
      apiFetch<{
        replies: { id: string; customerName: string; toPhone: string; messageText: string; status: string; sendAt: string }[];
      }>('/api/channels/scheduled-replies'),
  });
  const { data: resData } = useQuery({
    queryKey: ['hub-res'],
    queryFn: () =>
      apiFetch<{
        logs: { id: string; bookingRef: string; channel: string; guestName: string; checkIn: string; checkOut: string; amount: number; bookingId: string | null }[];
      }>('/api/channels/resavenue/logs'),
  });
  const { data: foodData } = useQuery({
    queryKey: ['hub-food'],
    queryFn: () =>
      apiFetch<{
        orders: { id: string; platform: string; externalOrderId: string; customerName: string; itemsSummary: string; billValue: number; status: string }[];
      }>('/api/pos/external-orders'),
  });
  const { data: queriesData, refetch: refetchQueries } = useQuery({
    queryKey: ['hub-queries'],
    queryFn: () =>
      apiFetch<{
        queries: { id: string; roomNumber: string; guestName: string; guestPhone: string; category: string; message: string; status: string; createdAt: string }[];
      }>('/api/channels/room-queries'),
  });

  const tabs = [
    { id: 'whatsapp' as const, label: 'WhatsApp Log', icon: MessageSquare, count: custLogsData?.logs.length ?? 0 },
    { id: 'room-query' as const, label: 'Room Queries', icon: BellRing, count: queriesData?.queries.length ?? 0 },
    { id: 'resavenue' as const, label: 'ResAvenue OTA', icon: CalendarCheck2, count: resData?.logs.length ?? 0 },
    { id: 'food' as const, label: 'Food Orders', icon: UtensilsCrossed, count: foodData?.orders.length ?? 0 },
    { id: 'scheduled' as const, label: 'Auto Replies', icon: Clock, count: schedData?.replies.length ?? 0 },
  ];

  return (
    <div className="w-full space-y-4 bg-[#f7f3ec] -m-1 p-3.5 rounded-2xl border border-[#d4c0a5] text-[#302720]">
      <div className="bg-[#49352a] text-[#f7f3ec] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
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
            <h1 className="text-base font-bold flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#e8dcc8] animate-pulse" />
              HotMag Live Reception Hub
            </h1>
            <p className="text-[11px] text-[#e8dcc8]/90">
              Same-day WhatsApp messages grouped automatically per guest • Live thermal print &amp; voice alerts
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
              voiceEnabled ? 'bg-[#47785b] text-white' : 'bg-[#e8dcc8] text-[#34251e]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Voice: {voiceEnabled ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#e8dcc8] text-[#34251e] font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-2.5 rounded-xl bg-[#47785b]/15 border border-[#47785b] text-xs font-bold text-[#2f563f]">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-xs">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold cursor-pointer transition ${
                tab === t.id
                  ? 'bg-[#34251e] text-[#f7f3ec] shadow-xs'
                  : 'bg-white border border-[#d4c0a5] text-[#49352a] hover:bg-[#e8dcc8]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              <span className="px-1.5 py-0.2 rounded-full bg-black/15 text-[10px]">{t.count}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-[#d4c0a5] overflow-x-auto max-h-[600px] overflow-y-auto">
        {tab === 'whatsapp' && (
          <table className="w-full text-xs">
            <thead className="bg-[#f7f3ec] text-[#6a5243] border-b border-[#d4c0a5] sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3 text-left">Guest Name</th>
                <th className="px-4 py-3 text-left">Messages (Same-Day Grouped)</th>
                <th className="px-4 py-3 text-left">Phone</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Time</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0e6d6]">
              {(custLogsData?.logs ?? []).map((log) => {
                const dt = new Date(log.lastMessageAt || log.checkInTime);
                const msgs = Array.isArray(log.messages) ? log.messages : [];
                const latestMsg =
                  msgs.length > 0 ? msgs[msgs.length - 1].text : log.lastMessage || 'WhatsApp Check-in';
                const isOpen = openMsgLogId === log.id;
                const bookingLocked = Boolean(log.bookingId || log.bookedRoomName);

                return (
                  <tr key={log.id} className="hover:bg-[#f7f3ec]/50 align-top">
                    <td className="px-4 py-3 font-semibold text-[#34251e]">
                      <div className="flex items-center gap-2">
                        {log.hasUnreadMessage && (
                          <span className="relative flex h-2.5 w-2.5 shrink-0" title="New message">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                          </span>
                        )}
                        <div>
                          <div>{log.name}</div>
                          {log.couponCode && (
                            <div className="text-[10px] font-mono text-[#958273]">
                              {log.couponCode}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-[290px]">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMsgLogId(isOpen ? null : log.id);
                          if (log.hasUnreadMessage) {
                            void apiFetch(`/api/channels/customer-logs/${log.id}/mark-read`, {
                              method: 'POST',
                            }).then(() => refetchLogs());
                          }
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#d4c0a5] bg-white text-left text-xs text-[#34251e] hover:border-[#8c6e58] cursor-pointer"
                      >
                        <span className="truncate">{latestMsg}</span>
                        <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#f7f3ec] text-[10px] font-bold text-[#6a5243]">
                          {msgs.length || 1} ▾
                        </span>
                      </button>
                      {isOpen && (
                        <div className="mt-1.5 rounded-lg border border-[#d4c0a5] bg-white shadow-lg p-2 space-y-1.5 max-h-48 overflow-y-auto">
                          {msgs.length === 0 ? (
                            <p className="text-xs text-[#6a5243]">Initial check-in message</p>
                          ) : (
                            msgs.map((m, idx) => (
                              <div
                                key={idx}
                                className="text-xs border-b last:border-b-0 border-[#f0e6d6] pb-1 last:pb-0"
                              >
                                <p className="text-[#34251e] font-medium break-words">
                                  {idx + 1}. {m.text}
                                </p>
                                <p className="text-[10px] text-[#958273]">
                                  {new Date(m.timestamp).toLocaleString('en-IN')}
                                </p>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#6a5243] whitespace-nowrap">
                      {log.phone}
                    </td>
                    <td className="px-4 py-3 text-[#6a5243] whitespace-nowrap">
                      {dt.toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-[#6a5243] whitespace-nowrap">
                      {dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {bookingLocked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#f7f3ec] border border-[#d4c0a5] text-[#6a5243]">
                            {log.bookingCheckedOut
                              ? 'Checked Out'
                              : log.bookedRoomName
                                ? `Booked (${log.bookedRoomName})`
                                : 'Active Room'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/book-room?source=WHATSAPP&name=${encodeURIComponent(log.name)}&phone=${encodeURIComponent(log.phone)}`,
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1B7B47] text-white hover:bg-[#156339] cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Book Room
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/channels/customer-logs/${log.id}/reprint`, {
                              method: 'POST',
                            });
                            flashNotice(`Print job dispatched to HotMag Reception for ${log.name}!`);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#34251e] text-white hover:bg-[#49352a] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Reprint
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {tab === 'room-query' && (
          <table className="w-full text-xs">
            <thead className="bg-[#f7f3ec] text-[#6a5243] border-b border-[#d4c0a5] sticky top-0">
              <tr>
                <th className="px-4 py-3 text-left">Room</th>
                <th className="px-4 py-3 text-left">Guest</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-left">Request</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0e6d6]">
              {(queriesData?.queries ?? []).map((q) => (
                <tr key={q.id} className="hover:bg-[#f7f3ec]/50">
                  <td className="px-4 py-3 font-extrabold text-[#34251e]">{q.roomNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{q.guestName}</div>
                    {q.guestPhone && <div className="text-[10px] font-mono text-[#958273]">{q.guestPhone}</div>}
                  </td>
                  <td className="px-4 py-3">{q.category}</td>
                  <td className="px-4 py-3">{q.message}</td>
                  <td className="px-4 py-3 font-bold">{q.status}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/channels/room-queries/${q.id}/replay-voice`, {
                            method: 'POST',
                          });
                          flashNotice(`Voice alert replayed for Room ${q.roomNumber}`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d4c0a5] text-[#34251e] hover:bg-[#f7f3ec] font-semibold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Voice
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/channels/room-queries/${q.id}/reprint`, {
                            method: 'POST',
                          });
                          flashNotice(`Room query slip sent to printer for Room ${q.roomNumber}`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d4c0a5] text-[#34251e] hover:bg-[#f7f3ec] font-semibold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Reprint
                      </button>
                      {q.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/channels/room-queries/${q.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: 'COMPLETED' }),
                            });
                            await refetchQueries();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#47785b] text-white font-bold cursor-pointer"
                        >
                          Done
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'scheduled' && (
          <table className="w-full text-xs">
            <thead className="bg-[#f7f3ec] text-[#6a5243] border-b border-[#d4c0a5] sticky top-0">
              <tr>
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-left">Phone</th>
                <th className="px-4 py-3 text-left">Message</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Scheduled At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0e6d6]">
              {(schedData?.replies ?? []).map((s) => (
                <tr key={s.id} className="hover:bg-[#f7f3ec]/50">
                  <td className="px-4 py-3 font-bold">{s.customerName}</td>
                  <td className="px-4 py-3 font-mono">{s.toPhone}</td>
                  <td className="px-4 py-3 max-w-md truncate">{s.messageText}</td>
                  <td className="px-4 py-3 font-bold">{s.status}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#958273]">
                    {new Date(s.sendAt).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'resavenue' && (
          <table className="w-full text-xs">
            <thead className="bg-[#f7f3ec] text-[#6a5243] border-b border-[#d4c0a5] sticky top-0">
              <tr>
                <th className="px-4 py-3 text-left">Ref</th>
                <th className="px-4 py-3 text-left">Channel</th>
                <th className="px-4 py-3 text-left">Guest</th>
                <th className="px-4 py-3 text-left">Stay</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Folio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0e6d6]">
              {(resData?.logs ?? []).map((r) => (
                <tr key={r.id} className="hover:bg-[#f7f3ec]/50">
                  <td className="px-4 py-3 font-mono">{r.bookingRef}</td>
                  <td className="px-4 py-3 font-bold text-[#49352a]">{r.channel}</td>
                  <td className="px-4 py-3">{r.guestName}</td>
                  <td className="px-4 py-3">
                    {r.checkIn} → {r.checkOut}
                  </td>
                  <td className="px-4 py-3 text-right font-bold">₹{r.amount}</td>
                  <td className="px-4 py-3 text-right">
                    {r.bookingId ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/folio/${r.bookingId}`)}
                        className="px-2.5 py-1 rounded-lg bg-[#49352a] text-[#f7f3ec] font-bold cursor-pointer"
                      >
                        View
                      </button>
                    ) : (
                      'Unassigned'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'food' && (
          <table className="w-full text-xs">
            <thead className="bg-[#f7f3ec] text-[#6a5243] border-b border-[#d4c0a5] sticky top-0">
              <tr>
                <th className="px-4 py-3 text-left">Platform</th>
                <th className="px-4 py-3 text-left">Order ID</th>
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-left">Items</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0e6d6]">
              {(foodData?.orders ?? []).map((o) => (
                <tr key={o.id} className="hover:bg-[#f7f3ec]/50">
                  <td className="px-4 py-3 font-bold text-[#49352a]">{o.platform}</td>
                  <td className="px-4 py-3 font-mono">{o.externalOrderId}</td>
                  <td className="px-4 py-3">{o.customerName}</td>
                  <td className="px-4 py-3">{o.itemsSummary}</td>
                  <td className="px-4 py-3 text-right font-bold">₹{o.billValue}</td>
                  <td className="px-4 py-3">{o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
