// Small shared pieces for the admin screens (same look as the storefront: slate + indigo).
import { AlertCircle, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError, MESSAGES } from '../../api/errors';
import { formatDzd } from '../../api/format';
import { useI18n } from '../../i18n';

export const errorText = (err: unknown): string =>
  err instanceof ApiError ? err.message : MESSAGES.generic;

export function Money({ amount, className = '' }: { amount: number; className?: string }) {
  return <span dir="ltr" className={`font-mono ${className}`}>{formatDzd(amount)}</span>;
}

export function ErrorBox({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  if (!message) return null;
  return (
    <div role="alert" className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-xs sm:text-sm font-semibold flex items-center gap-2">
      <AlertCircle size={16} aria-hidden="true" />
      <span className="flex-1">{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="underline font-bold">{t.retry}</button>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-slate-500 text-sm">
      <Loader2 className="animate-spin" size={18} aria-hidden="true" /> {label ?? t.loading}
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white rounded-2xl border border-slate-100 shadow-sm ${className}`}>{children}</div>;
}

export const inputClass =
  'w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 text-sm';
export const buttonClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 disabled:cursor-not-allowed text-white text-sm font-bold';
export const ghostButtonClass =
  'inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-50';
