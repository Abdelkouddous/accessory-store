import { messages } from '../i18n';

const NBSP = '\u00A0';

/** 2400 → "2 400" (Arabic and French, no-break space) or "2,400" (English). Whole dinars only. */
export function groupDigits(amount: number): string {
  const n = Math.round(amount);
  const sign = n < 0 ? '-' : '';
  return sign + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, messages().money.separator);
}

/** 2400 → "2 400 دج" or "2,400 DZD" (no-break spaces so the amount never wraps). Whole dinars only. */
export function formatDzd(amount: number, currency = messages().money.currency): string {
  return `${groupDigits(amount)}${NBSP}${currency}`;
}
