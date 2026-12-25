import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n';

/** Shown while the store data loads. After a few seconds (Render free tier waking up) it says so. */
export function LoadingScreen({ slow }: { slow: boolean }) {
  const { t } = useI18n();
  return (
    <div role="status" aria-live="polite" className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 p-6 text-center">
      <Loader2 className="animate-spin text-indigo-600" size={36} aria-hidden="true" />
      <p className="text-sm font-bold text-slate-700">{t.loadingStore}</p>
      {slow && (
        <p className="text-xs text-slate-500 max-w-xs">{t.wakingUp}</p>
      )}
    </div>
  );
}

/** Shown when the store can't load (network, server down). Never falls back to stale local data. */
export function LoadErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 p-6 text-center">
      <AlertCircle className="text-rose-500" size={36} aria-hidden="true" />
      <p className="text-sm font-bold text-slate-800 max-w-sm">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
      >
        <RefreshCw size={16} aria-hidden="true" />
        {t.retry}
      </button>
    </div>
  );
}
