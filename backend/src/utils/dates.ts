/**
 * Date utilities using pure YYYY-MM-DD strings (no local timezone drift).
 */
export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Enumerates all stay nights [checkInDate, checkOutDate).
 * If checkInDate === checkOutDate (same-day / day-use / inhouse), returns [checkInDate].
 */
export function enumerateStayDates(checkInDate: string, checkOutDate: string): string[] {
  if (checkOutDate <= checkInDate) {
    return [checkInDate];
  }
  const dates: string[] = [];
  let cursor = checkInDate;
  let guard = 0;
  while (cursor < checkOutDate && guard < 365) {
    dates.push(cursor);
    cursor = addDaysIso(cursor, 1);
    guard += 1;
  }
  return dates.length > 0 ? dates : [checkInDate];
}

export function getConsecutiveDates(startDate: string, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(addDaysIso(startDate, i));
  }
  return out;
}
