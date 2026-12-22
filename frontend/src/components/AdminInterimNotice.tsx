import { ArrowRight, Lock } from 'lucide-react';

/**
 * Temporary admin screen between PR B and PR C of ADR-0003. Never deployed on its own:
 * the owner deploys B and C together. PR C replaces it with the API-backed dashboard.
 */
export default function AdminInterimNotice({ onBack }: { onBack: () => void }) {
  return (
    <div dir="rtl" className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-center gap-5 p-6 text-center">
      <Lock size={36} className="text-indigo-400" aria-hidden="true" />
      <h1 className="text-xl font-black">لوحة التحكم قيد الترقية</h1>
      <p className="text-sm text-slate-300 max-w-md">
        أصبحت الطلبات تُحفظ على الخادم. لوحة التحكم الجديدة بتسجيل الدخول ستكون متاحة قريباً.
      </p>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-sm font-bold">
        <ArrowRight size={16} aria-hidden="true" />
        العودة إلى المتجر
      </button>
    </div>
  );
}
