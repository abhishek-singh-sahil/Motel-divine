import { useQuery } from '@tanstack/react-query';
import { QrCode } from 'lucide-react';
import { apiFetch } from '../services/apiClient';

export default function RoomQueriesPage() {
  const { data: qData, refetch: refetchQ } = useQuery({
    queryKey: ['room-queries'],
    queryFn: () =>
      apiFetch<{
        queries: {
          id: string;
          roomNumber: string;
          guestName: string;
          guestPhone: string;
          category: string;
          inputType: string;
          message: string;
          status: string;
          createdAt: string;
        }[];
      }>('/api/channels/room-queries'),
  });

  const { data: offersData } = useQuery({
    queryKey: ['daily-offers'],
    queryFn: () =>
      apiFetch<{
        offers: {
          id: string;
          dayOfWeek: string;
          title: string;
          discountText: string;
          validHours: string;
        }[];
      }>('/api/channels/offers'),
  });

  return (
    <div className="w-full space-y-4 bg-[#f7f3ec] -m-1 p-3 rounded-2xl border border-[#d4c0a5] text-[#302720]">
      <div className="bg-[#49352a] text-[#f7f3ec] rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-base font-bold flex items-center gap-2">
          <QrCode className="w-5 h-5 text-[#e8dcc8]" />
          Room QR Service Queries &amp; Active Offers (HotMag)
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white rounded-xl border border-[#d4c0a5] overflow-hidden">
          <div className="p-3 bg-[#e8dcc8] text-[#34251e] text-xs font-extrabold uppercase tracking-wider">
            Live Room QR Requests ({qData?.queries.length ?? 0})
          </div>
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#f7f3ec] border-b border-[#d4c0a5] sticky top-0">
                <tr>
                  <th className="p-2.5 text-left">Room</th>
                  <th className="p-2.5 text-left">Guest</th>
                  <th className="p-2.5 text-left">Category</th>
                  <th className="p-2.5 text-left">Message</th>
                  <th className="p-2.5 text-left">Status</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {(qData?.queries ?? []).map((q) => (
                  <tr key={q.id} className="border-t border-[#e8dcc8] hover:bg-[#f7f3ec]">
                    <td className="p-2.5 font-extrabold text-[#49352a]">{q.roomNumber}</td>
                    <td className="p-2.5">
                      <div className="font-semibold">{q.guestName}</div>
                      {q.guestPhone && (
                        <div className="text-[10px] font-mono text-[#958273]">{q.guestPhone}</div>
                      )}
                    </td>
                    <td className="p-2.5">{q.category}</td>
                    <td className="p-2.5">{q.message}</td>
                    <td className="p-2.5 font-bold">{q.status}</td>
                    <td className="p-2.5 text-right">
                      {q.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/channels/room-queries/${q.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: 'COMPLETED' }),
                            });
                            await refetchQ();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#47785b] text-white font-bold cursor-pointer"
                        >
                          Mark Done
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#d4c0a5] overflow-hidden">
          <div className="p-3 bg-[#e8dcc8] text-[#34251e] text-xs font-extrabold uppercase tracking-wider">
            Daily Offers ({offersData?.offers.length ?? 0})
          </div>
          <div className="p-3 space-y-2 text-xs max-h-[520px] overflow-y-auto">
            {(offersData?.offers ?? []).map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded-xl bg-[#f7f3ec] border border-[#d4c0a5] space-y-0.5"
              >
                <div className="flex justify-between gap-2">
                  <span className="font-extrabold text-[#34251e]">{o.dayOfWeek}</span>
                  <span className="text-[10px] text-[#958273]">{o.validHours}</span>
                </div>
                <div className="font-bold text-[#49352a]">{o.title}</div>
                <div className="text-[11px] text-[#302720]">{o.discountText}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
