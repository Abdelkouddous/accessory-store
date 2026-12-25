import { useI18n } from '../i18n';
import { DEMO_ADMIN, resetState } from './state';
import { DEMO_TEXTS } from './translations';

/** Always visible in the demo, so nobody mistakes it for a real shop or enters real details. */
export default function DemoBanner() {
  const d = DEMO_TEXTS[useI18n().lang];
  const reset = () => {
    resetState();
    sessionStorage.removeItem('admin_session');
    window.location.reload();
  };
  const link = 'font-bold underline underline-offset-2 hover:text-amber-700';
  return (
    <aside aria-label={d.title} className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs text-center px-4 py-2">
      <strong>{d.title}</strong>: {d.text}{' '}
      <a href="#admin" className={link}>{d.admin}</a>{' '}
      <span dir="ltr">(<code>{DEMO_ADMIN.email}</code> / <code>{DEMO_ADMIN.password}</code>)</span>{' · '}
      <button type="button" onClick={reset} className={link}>{d.reset}</button>
    </aside>
  );
}
