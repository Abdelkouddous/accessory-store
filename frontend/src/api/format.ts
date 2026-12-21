const NBSP = '\u00A0';

/** 2400 → "2 400 دج" (no-break spaces so the amount never wraps). Whole dinars only. */
export function formatDzd(amount: number, currency = 'دج'): string {
  const n = Math.round(amount);
  const sign = n < 0 ? '-' : '';
  const grouped = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${sign}${grouped}${NBSP}${currency}`;
}
