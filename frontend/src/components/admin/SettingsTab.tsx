import { useState, type FormEvent } from 'react';
import { updateShop } from '../../api/endpoints';
import { useI18n } from '../../i18n';
import type { ApiShop } from '../../api/types';
import { buttonClass, Card, ErrorBox, errorText, inputClass } from './ui';

/** Store settings, including the two ordering switches that drive the storefront's checkout mode. */
export default function SettingsTab({ shop, onSaved }: { shop: ApiShop; onSaved: (s: ApiShop) => void }) {
  const { t } = useI18n();
  const [form, setForm] = useState(shop);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noChanges, setNoChanges] = useState(false);
  const set = <K extends keyof ApiShop>(k: K, v: ApiShop[K]) => { setSaved(false); setForm((f) => ({ ...f, [k]: v })); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const changes: Partial<ApiShop> = {};
    for (const k of Object.keys(form) as (keyof ApiShop)[]) if (form[k] !== shop[k]) (changes as Record<string, unknown>)[k] = form[k];
    if (!Object.keys(changes).length) { setError(undefined); setSaved(false); setNoChanges(true); return; }
    setNoChanges(false);
    setBusy(true);
    setError(undefined);
    try {
      const updated = await updateShop(changes);
      setForm(updated);
      onSaved(updated);
      setSaved(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        {saved && <p role="status" className="text-sm font-bold text-emerald-600">{t.admin.settings.saved}</p>}
        {noChanges && <p role="status" className="text-sm text-slate-500">{t.admin.settings.noChanges}</p>}
        <div className="space-y-1">
          <label htmlFor="s-name" className="text-xs font-bold text-slate-700">{t.admin.settings.name}</label>
          <input id="s-name" required minLength={2} value={form.storeName} onChange={(e) => set('storeName', e.target.value)} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="s-whatsapp" className="text-xs font-bold text-slate-700">{t.admin.settings.whatsapp}</label>
          <input id="s-whatsapp" dir="ltr" required value={form.whatsappNumber} onChange={(e) => set('whatsappNumber', e.target.value)} className={`${inputClass} font-mono`} placeholder="+213550123456" />
        </div>
        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-slate-700">{t.admin.settings.methods}</legend>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowDashboardOrder} onChange={(e) => set('allowDashboardOrder', e.target.checked)} /> {t.admin.settings.online}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowWhatsAppOrder} onChange={(e) => set('allowWhatsAppOrder', e.target.checked)} /> {t.admin.settings.viaWhatsApp}</label>
          {!form.allowDashboardOrder && !form.allowWhatsAppOrder && (
            <p className="text-xs text-amber-700 font-semibold">{t.admin.settings.bothOff}</p>
          )}
        </fieldset>
        <button type="submit" disabled={busy} className={buttonClass}>{busy ? t.admin.saving : t.admin.settings.save}</button>
      </form>
    </Card>
  );
}
