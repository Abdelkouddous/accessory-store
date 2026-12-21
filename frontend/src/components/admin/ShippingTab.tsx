import { useEffect, useState } from 'react';
import { listWilayas, updateWilaya } from '../../api/endpoints';
import type { ApiWilaya } from '../../api/types';
import { Card, ErrorBox, errorText, ghostButtonClass, inputClass, Spinner } from './ui';

/** Delivery prices per wilaya (all 58, including unavailable ones). */
export default function ShippingTab() {
  const [wilayas, setWilayas] = useState<ApiWilaya[]>();
  const [error, setError] = useState<string>();
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Record<number, { homePrice: number; deskPrice: number }>>({});
  const [savingCode, setSavingCode] = useState<number>();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    listWilayas({ available_only: false })
      .then((w) => { if (alive) setWilayas(w); })
      .catch((err) => { if (alive) setError(errorText(err)); });
    return () => { alive = false; };
  }, [tick]);

  const save = async (w: ApiWilaya, changes: Partial<Pick<ApiWilaya, 'homePrice' | 'deskPrice' | 'available'>>) => {
    setSavingCode(w.code);
    setError(undefined);
    try {
      const updated = await updateWilaya(w.code, changes);
      setWilayas((prev) => prev?.map((x) => (x.code === updated.code ? updated : x)));
      setDraft(({ [w.code]: _, ...rest }) => rest);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSavingCode(undefined);
    }
  };

  const q = search.trim().toLowerCase();
  const shown = (wilayas ?? []).filter((w) => !q || w.nameAr.includes(search.trim()) || w.nameFr.toLowerCase().includes(q) || String(w.code) === q);
  return (
    <div className="space-y-4">
      <label htmlFor="wilaya-search" className="sr-only">بحث عن ولاية</label>
      <input id="wilaya-search" type="search" placeholder="ابحث عن ولاية (الاسم أو الرقم)" value={search} onChange={(e) => setSearch(e.target.value)} className={inputClass} />
      <ErrorBox message={error} onRetry={() => setTick((t) => t + 1)} />
      {!wilayas ? (!error && <Spinner />) : (
        <Card className="divide-y divide-slate-100">
          {shown.map((w) => {
            const d = draft[w.code] ?? { homePrice: w.homePrice, deskPrice: w.deskPrice };
            const dirty = d.homePrice !== w.homePrice || d.deskPrice !== w.deskPrice;
            return (
              <div key={w.code} className={`p-3 flex flex-wrap items-center gap-3 ${w.available ? '' : 'opacity-60'}`}>
                <div className="w-40 text-sm font-bold"><span dir="ltr" className="font-mono text-slate-400">{String(w.code).padStart(2, '0')}</span> {w.nameAr}</div>
                <label className="text-xs text-slate-500 flex items-center gap-1">للمنزل
                  <input dir="ltr" type="number" min={0} step={10} value={d.homePrice} aria-label={`سعر التوصيل للمنزل - ${w.nameAr}`}
                    onChange={(e) => setDraft((p) => ({ ...p, [w.code]: { ...d, homePrice: Number(e.target.value) } }))} className={`${inputClass} w-24 py-1.5 font-mono`} />
                </label>
                <label className="text-xs text-slate-500 flex items-center gap-1">للمكتب
                  <input dir="ltr" type="number" min={0} step={10} value={d.deskPrice} aria-label={`سعر الاستلام من المكتب - ${w.nameAr}`}
                    onChange={(e) => setDraft((p) => ({ ...p, [w.code]: { ...d, deskPrice: Number(e.target.value) } }))} className={`${inputClass} w-24 py-1.5 font-mono`} />
                </label>
                {dirty && <button type="button" disabled={savingCode === w.code} onClick={() => save(w, d)} className={ghostButtonClass}>حفظ</button>}
                <label className="text-xs font-bold flex items-center gap-1 mr-auto">
                  <input type="checkbox" checked={w.available} disabled={savingCode === w.code} onChange={(e) => save(w, { available: e.target.checked })} />
                  التوصيل متاح
                </label>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
