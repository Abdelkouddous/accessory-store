import { DEMO_ADMIN, resetState } from './state';

/** Always visible in the demo, so nobody mistakes it for a real shop or enters real details. */
export default function DemoBanner() {
  const reset = () => {
    resetState();
    sessionStorage.removeItem('admin_session');
    window.location.reload();
  };
  const link = 'font-bold underline underline-offset-2 hover:text-amber-700';
  return (
    <aside aria-label="Portfolio demo" className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs text-center px-4 py-2 space-y-1">
      <p dir="rtl">نسخة تجريبية: الطلبات لا تُرسل إلى أي متجر، والبيانات تبقى في متصفحك فقط.</p>
      <p dir="ltr" lang="en">
        <strong>Portfolio demo</strong>: sample data, saved only in your browser. No order is sent.{' '}
        <a href="#admin" className={link}>Open admin</a>{' '}
        (<code>{DEMO_ADMIN.email}</code> / <code>{DEMO_ADMIN.password}</code>){' · '}
        <button type="button" onClick={reset} className={link}>Reset demo</button>
      </p>
    </aside>
  );
}
