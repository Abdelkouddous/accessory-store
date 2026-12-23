import { configureHttp } from '../api/http';
import { createDemoFetch } from './demoFetch';

const isWhatsApp = (url: string) => /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(url);
const explain = () => window.alert('نسخة تجريبية: لا تُرسل أي رسالة واتساب.\nDemo: WhatsApp is turned off, no message is sent.');

/** Routes every API call to the in-browser demo and blocks WhatsApp links, so the demo contacts nobody. */
export function installDemo(): void {
  configureHttp({ baseUrl: 'https://demo.invalid/api/v1', fetch: createDemoFetch() });

  const open = window.open.bind(window);
  window.open = (url, ...rest) => {
    if (isWhatsApp(String(url ?? ''))) { explain(); return null; }
    return open(url, ...rest);
  };
  document.addEventListener('click', (e) => {
    const link = (e.target as Element | null)?.closest?.('a');
    if (link && isWhatsApp(link.href)) { e.preventDefault(); explain(); }
  }, true);
}
