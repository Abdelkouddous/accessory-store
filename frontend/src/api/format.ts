const NBSP = '\u00A0';

/** 2400 → "2 400" (no-break space between thousands). Whole dinars only. */
export function groupDigits(amount: number): string {
  const n = Math.round(amount);
  const sign = n < 0 ? '-' : '';
  return sign + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** 2400 → "2 400 دج" (no-break spaces so the amount never wraps). Whole dinars only. */
export function formatDzd(amount: number, currency = 'دج'): string {
  return `${groupDigits(amount)}${NBSP}${currency}`;
}
