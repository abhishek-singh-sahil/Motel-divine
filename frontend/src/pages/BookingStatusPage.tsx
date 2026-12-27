import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, BedDouble } from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { BoldDatePicker } from '../components/BoldDatePicker';
import { formatDateDDMMMYYYY } from '../utils/dates';

interface TapeChartResponse {
  startDate: string;
  dates: string[];
  rooms: {
    id: string;
    roomNumber: string;
    floorNo: number;
    roomType: string;
    baseRate: number;
    days: {
      date: string;
      status: 'AVAILABLE' | 'BOOKED' | 'CHECKED_IN';
      bookingId: string | null;
      guestName: string | null;
      source: string | null;
    }[];
  }[];
}

function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function BookingStatusPage() {
  const navigate = useNavigate();
  const [startDate, setStartDate] = useState(todayStr);
  const [daysCount, setDaysCount] = useState(4);
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['tape-chart', startDate, daysCount],
    queryFn: () =>
      apiFetch<TapeChartResponse>(
        `/api/dashboard/tape-chart?startDate=${startDate}&days=${daysCount}`,
      ),
  });

  const toggleRoom = (roomId: string) => {
    setSelectedRoomIds((prev) =>
      prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId],
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-base font-bold text-slate-800 mr-2">
            Room Booking Status ({daysCount}-Day Tape Chart)
          </h1>
          <button
            type="button"
            onClick={() => setStartDate((d) => addDays(d, -daysCount))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium hover:bg-slate-100"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev {daysCount} Days
          </button>
          <BoldDatePicker value={startDate} onChange={setStartDate} />
          <button
            type="button"
            onClick={() => setStartDate((d) => addDays(d, daysCount))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium hover:bg-slate-100"
          >
            Next {daysCount} Days
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <select
            value={daysCount}
            onChange={(e) => setDaysCount(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium"
          >
            <option value={4}>4 Days</option>
            <option value={7}>7 Days</option>
            <option value={14}>14 Days</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            if (selectedRoomIds.length === 0) {
              alert('Select rooms to book for these consecutive days.');
              return;
            }
            const endDate = addDays(startDate, daysCount);
            navigate(
              `/book-room?rooms=${selectedRoomIds.join(',')}&date=${startDate}&checkOut=${endDate}`,
            );
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          <BedDouble className="w-4 h-4" />
          Book Selected for All {daysCount} Days ({selectedRoomIds.length})
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading tape chart...</div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="p-2.5 text-left sticky left-0 bg-slate-900 z-10 w-36">Room</th>
                {(data?.dates ?? []).map((d) => (
                  <th key={d} className="p-2.5 text-center border-l border-slate-700 min-w-32 font-bold">
                    {formatDateDDMMMYYYY(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(data?.rooms ?? []).map((room) => {
                const allAvailable = room.days.every((d) => d.status === 'AVAILABLE');
                return (
                  <tr key={room.id} className="border-t border-slate-200 hover:bg-slate-50">
                    <td className="p-2 font-semibold sticky left-0 bg-white border-r border-slate-200 flex items-center justify-between gap-2">
                      <span>
                        {room.roomNumber} <span className="text-slate-400">{room.roomType}</span>
                      </span>
                      {allAvailable && (
                        <input
                          type="checkbox"
                          checked={selectedRoomIds.includes(room.id)}
                          onChange={() => toggleRoom(room.id)}
                          className="accent-emerald-600"
                        />
                      )}
                    </td>
                    {room.days.map((day) => (
                      <td
                        key={day.date}
                        className="p-1.5 border-l border-slate-200 text-center"
                      >
                        {day.status === 'AVAILABLE' ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/book-room?rooms=${room.id}&date=${day.date}`)
                            }
                            className="w-full py-1 px-2 rounded bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-medium cursor-pointer"
                          >
                            Available
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => day.bookingId && navigate(`/folio/${day.bookingId}`)}
                            className={`w-full py-1 px-2 rounded font-medium truncate cursor-pointer ${
                              day.status === 'BOOKED'
                                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                : 'bg-rose-100 text-rose-900 hover:bg-rose-200'
                            }`}
                          >
                            {day.guestName || day.status}
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
