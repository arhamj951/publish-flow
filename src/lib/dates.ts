export const DAY = 86_400_000;
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
/** Midday, so a clock change can never tip "plus 30 days" onto the wrong date. */
export const midday = (t: number) => new Date(t).setHours(12, 0, 0, 0);
export function relDays(t: number, now: number): string {
  const d = Math.round((t - now) / DAY);
  return d === 0 ? 'today' : d > 0 ? `in ${plural(d, 'day')}` : `${plural(-d, 'day')} ago`;
}
