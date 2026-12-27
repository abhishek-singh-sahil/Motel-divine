const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats YYYY-MM-DD (or ISO timestamp) into "20-Dec-2026".
 */
export function formatDateDDMMMYYYY(input?: string | null): string {
  if (!input) return '--';
  const iso = input.slice(0, 10);
  const parts = iso.split('-');
  if (parts.length !== 3) return input;
  const [y, m, d] = parts;
  const monthIdx = Number(m) - 1;
  const mon = MONTHS[monthIdx];
  if (!mon) return input;
  return `${d.padStart(2, '0')}-${mon}-${y}`;
}
