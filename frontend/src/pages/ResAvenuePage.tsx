import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Globe } from 'lucide-react';
import { apiFetch, apiUrl } from '../services/apiClient';

export default function ResAvenuePage() {
  const navigate = useNavigate();
  const [sampleStatus, setSampleStatus] = useState('');

  const { data, refetch } = useQuery({
    queryKey: ['resavenue-logs'],
    queryFn: () =>
      apiFetch<{
        config: { enabled: boolean; hotelCode: string };
        logs: {
          id: string;
          bookingRef: string;
          channel: string;
          guestName: string;
          phone: string;
          roomType: string;
          checkIn: string;
          checkOut: string;
          amount: number;
          payStatus: string;
          bookingId: string | null;
          receivedAt: string;
        }[];
      }>('/api/channels/resavenue/logs'),
  });

  const testWebhook = async () => {
    const xml = `<OTA_HotelResNotifRQ ResStatus="Commit"><HotelReservations><HotelReservation><UniqueID ID="RA-${Date.now().toString().slice(-5)}" /><BookingChannel Type="OTA"><CompanyName>MAKEMYTRIP</CompanyName></BookingChannel><RoomStays><RoomStay><RoomTypes><RoomType><RoomDescription Name="AC" /></RoomType></RoomTypes><TimeSpan Start="2026-12-20" End="2026-12-21" /><Total TotalBookingAmount="2000" /></RoomStay></RoomStays><ResGuests><ResGuest><Profiles><ProfileInfo><Profile><Customer><PersonName><GivenName>Test</GivenName><Surname>Guest</Surname></PersonName><Telephone PhoneNumber="9999999999" /></Customer></Profile></ProfileInfo></Profiles></ResGuest></ResGuests></HotelReservation></HotelReservations></OTA_HotelResNotifRQ>`;
    const res = await fetch(apiUrl('/api/channels/webhooks/resavenue'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/xml' },
      body: xml,
    });
    setSampleStatus(res.ok ? 'Webhook XML ingested & room auto-assigned!' : 'Webhook error');
    await refetch();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Globe className="w-5 h-5 text-indigo-600" />
          ResAvenue OTA XML Channel Manager
        </h1>
        <button
          type="button"
          onClick={() => void testWebhook()}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
        >
          Simulate ResAvenue XML Push
        </button>
      </div>

      {sampleStatus && (
        <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 font-semibold">
          {sampleStatus}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-semibold">Webhook Endpoint:</span>{' '}
          <code className="bg-slate-100 px-2 py-0.5 rounded">
            POST /api/channels/webhooks/resavenue
          </code>
        </div>
        <div>
          Hotel Code: <strong>{data?.config.hotelCode || 'MD001'}</strong>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-2.5 text-left">Booking Ref</th>
              <th className="p-2.5 text-left">Channel</th>
              <th className="p-2.5 text-left">Guest</th>
              <th className="p-2.5 text-left">Room Type</th>
              <th className="p-2.5 text-left">Dates</th>
              <th className="p-2.5 text-right">Amount</th>
              <th className="p-2.5 text-left">Status</th>
              <th className="p-2.5 text-right">Booking</th>
            </tr>
          </thead>
          <tbody>
            {(data?.logs ?? []).map((log) => (
              <tr key={log.id} className="border-t border-slate-100">
                <td className="p-2.5 font-mono font-semibold">{log.bookingRef}</td>
                <td className="p-2.5 font-semibold text-indigo-700">{log.channel}</td>
                <td className="p-2.5">
                  {log.guestName} ({log.phone})
                </td>
                <td className="p-2.5">{log.roomType}</td>
                <td className="p-2.5">
                  {log.checkIn} → {log.checkOut}
                </td>
                <td className="p-2.5 text-right font-bold">₹{log.amount}</td>
                <td className="p-2.5">{log.payStatus}</td>
                <td className="p-2.5 text-right">
                  {log.bookingId ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/folio/${log.bookingId}`)}
                      className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold"
                    >
                      Open Folio
                    </button>
                  ) : (
                    <span className="text-slate-400">Unassigned</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
