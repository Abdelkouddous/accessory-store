import { Edit, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createProduct, deleteProduct, listProducts, updateProduct } from '../../api/endpoints';
import type { ApiProduct, ProductForm } from '../../api/types';
import { buttonClass, Card, ErrorBox, errorText, ghostButtonClass, inputClass, Money, Spinner } from './ui';

export const CATEGORIES: Record<string, string> = {
  cases: 'أغطية وهواتف', chargers: 'شواحن وكوابل', headphones: 'سماعات وصوتيات', protection: 'حماية الشاشة',
};
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const emptyForm = (): ProductForm => ({
  slug: `product-${Date.now().toString(36)}`, title: '', description: '', price: 0, comparePrice: undefined,
  category: 'cases', images: [], features: [], inStock: true,
});
const toForm = (p: ApiProduct): ProductForm => ({
  slug: p.slug, title: p.title, description: p.description, price: p.price, comparePrice: p.comparePrice,
  category: p.category, images: p.images, features: p.features, inStock: p.inStock,
});

/** Fields of `next` that differ from `prev` (PATCH sends only these). */
export function changedFields(prev: ProductForm, next: ProductForm): Partial<Omit<ProductForm, 'slug'>> {
  const out: Partial<Omit<ProductForm, 'slug'>> = {};
  for (const k of ['title', 'description', 'price', 'comparePrice', 'category', 'images', 'features', 'inStock'] as const) {
    if (JSON.stringify(prev[k] ?? null) !== JSON.stringify(next[k] ?? null)) (out as Record<string, unknown>)[k] = next[k];
  }
  return out;
}

function ProductModal({ product, onClose, onSaved }: {
  product: ApiProduct | null; onClose: () => void; onSaved: (p: ApiProduct) => void;
}) {
  const initial = product ? toForm(product) : emptyForm();
  const [form, setForm] = useState<ProductForm>(initial);
  // Prices as typed, so an emptied field is an error instead of silently becoming 0.
  const [priceText, setPriceText] = useState(product ? String(initial.price) : '');
  const [compareText, setCompareText] = useState(initial.comparePrice ? String(initial.comparePrice) : '');
  const firstField = useRef<HTMLInputElement>(null);

  // Keyboard: focus the first field on open, Escape closes, focus returns to the opener on close.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => { // runs once per opening, not on every render
    const opener = document.activeElement as HTMLElement | null;
    firstField.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, []);
  const [imageUrl, setImageUrl] = useState(initial.images[0] ?? '');
  const [featuresText, setFeaturesText] = useState(initial.features.join('\n'));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ProductForm>(k: K, v: ProductForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^\d+$/.test(priceText.trim())) return setError('أدخل سعراً صحيحاً بالدينار');
    if (compareText.trim() && !/^\d+$/.test(compareText.trim())) return setError('السعر القديم غير صحيح');
    const next: ProductForm = {
      ...form,
      price: Number(priceText.trim()),
      comparePrice: compareText.trim() ? Number(compareText.trim()) : undefined,
      // Editing image #1 keeps any extra images the product already has.
      images: imageUrl.trim() ? [imageUrl.trim(), ...initial.images.slice(1)] : initial.images.slice(1),
      features: featuresText.split('\n').map((f) => f.trim()).filter(Boolean),
    };
    if (!product && !SLUG.test(next.slug)) return setError('الرابط المختصر: حروف لاتينية صغيرة وأرقام وشرطات فقط');
    if (next.comparePrice && next.comparePrice <= next.price) return setError('السعر القديم يجب أن يكون أكبر من السعر');
    setBusy(true);
    setError(undefined);
    try {
      if (product) {
        const changes = changedFields(initial, next);
        onSaved(Object.keys(changes).length ? await updateProduct(product.id, changes) : product);
      } else {
        onSaved(await createProduct(next));
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
      <form onSubmit={submit} className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="product-modal-title" className="text-lg font-black">{product ? 'تعديل المنتج' : 'منتج جديد'}</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="text-slate-400 hover:text-slate-700"><X size={20} /></button>
        </div>
        <ErrorBox message={error} />
        <div className="space-y-1">
          <label htmlFor="p-title" className="text-xs font-bold text-slate-700">اسم المنتج</label>
          <input id="p-title" ref={firstField} required minLength={2} value={form.title} onChange={(e) => set('title', e.target.value)} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="p-slug" className="text-xs font-bold text-slate-700">الرابط المختصر (slug)</label>
          <input id="p-slug" dir="ltr" required disabled={!!product} value={form.slug} onChange={(e) => set('slug', e.target.value.toLowerCase())}
            className={`${inputClass} font-mono disabled:opacity-60`} aria-describedby="p-slug-help" />
          <p id="p-slug-help" className="text-[11px] text-slate-400">{product ? 'لا يمكن تغييره بعد الإنشاء' : 'حروف لاتينية صغيرة وأرقام وشرطات، مثال: leather-case'}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="p-price" className="text-xs font-bold text-slate-700">السعر (دج)</label>
            <input id="p-price" dir="ltr" inputMode="numeric" required value={priceText} onChange={(e) => setPriceText(e.target.value)} className={`${inputClass} font-mono`} />
          </div>
          <div className="space-y-1">
            <label htmlFor="p-compare" className="text-xs font-bold text-slate-700">السعر القديم (اختياري)</label>
            <input id="p-compare" dir="ltr" inputMode="numeric" value={compareText} onChange={(e) => setCompareText(e.target.value)} className={`${inputClass} font-mono`} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="p-category" className="text-xs font-bold text-slate-700">الفئة</label>
            <select id="p-category" value={form.category} onChange={(e) => set('category', e.target.value)} className={inputClass}>
              {Object.entries(CATEGORIES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm font-bold text-slate-700 pt-6">
            <input type="checkbox" checked={form.inStock} onChange={(e) => set('inStock', e.target.checked)} /> متوفر في المخزون
          </label>
        </div>
        <div className="space-y-1">
          <label htmlFor="p-image" className="text-xs font-bold text-slate-700">رابط الصورة الرئيسية</label>
          <input id="p-image" dir="ltr" type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className={inputClass} placeholder="https://…" />
        </div>
        <div className="space-y-1">
          <label htmlFor="p-desc" className="text-xs font-bold text-slate-700">الوصف</label>
          <textarea id="p-desc" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="p-features" className="text-xs font-bold text-slate-700">المميزات (سطر لكل ميزة)</label>
          <textarea id="p-features" rows={3} value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} className={inputClass} />
        </div>
        <button type="submit" disabled={busy} className={`${buttonClass} w-full`}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
      </form>
    </div>
  );
}

/** Catalog management. Deleting is safe for history: orders keep a copy of title and price. */
export default function ProductsTab({ onChanged }: { onChanged: () => void }) {
  const [products, setProducts] = useState<ApiProduct[]>();
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<ApiProduct | null | undefined>(undefined); // null = new
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(undefined);
    listProducts({ limit: 100 })
      .then((page) => { if (alive) { setProducts(page.items); setTotal(page.total); } })
      .catch((err) => { if (alive) setError(errorText(err)); });
    return () => { alive = false; };
  }, [tick]);

  const remove = async (p: ApiProduct) => {
    if (!window.confirm(`حذف المنتج «${p.title}»؟ الطلبات السابقة تحتفظ بنسخة منه.`)) return;
    try {
      await deleteProduct(p.id);
      setProducts((prev) => prev?.filter((x) => x.id !== p.id));
      onChanged();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const saved = (p: ApiProduct) => {
    setProducts((prev) => (prev?.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [p, ...(prev ?? [])]));
    setEditing(undefined);
    onChanged();
  };

  const shown = (products ?? []).filter((p) => !search.trim() || p.title.includes(search.trim()) || p.slug.includes(search.trim().toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <label htmlFor="product-search" className="sr-only">بحث في المنتجات</label>
        <input id="product-search" type="search" placeholder="بحث بالاسم أو الرابط المختصر" value={search} onChange={(e) => setSearch(e.target.value)} className={inputClass} />
        <button type="button" onClick={() => setEditing(null)} className={`${buttonClass} shrink-0`}><Plus size={16} aria-hidden="true" /> منتج جديد</button>
      </div>
      <ErrorBox message={error} onRetry={() => setTick((t) => t + 1)} />
      {products && total > products.length && (
        <p role="status" className="text-xs text-amber-700 font-semibold">يعرض أول {products.length} منتجاً من {total}. استخدم البحث في واجهة API لباقي المنتجات.</p>
      )}
      {!products ? (!error && <Spinner />) : (
        <ul className="grid sm:grid-cols-2 gap-3" aria-label="المنتجات">
          {shown.map((p) => (
            <li key={p.id}>
              <Card className="p-4 flex gap-3">
                {p.images[0] && <img src={p.images[0]} alt="" className="w-16 h-16 rounded-xl object-cover shrink-0" referrerPolicy="no-referrer" />}
                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{p.title}</h3>
                  <div className="text-xs text-slate-500"><Money amount={p.price} /> · {CATEGORIES[p.category] ?? p.category} · <span dir="ltr" className="font-mono">{p.slug}</span></div>
                  <span className={`text-[11px] font-bold ${p.inStock ? 'text-emerald-600' : 'text-rose-600'}`}>{p.inStock ? 'متوفر' : 'نفد من المخزون'}</span>
                </div>
                <div className="flex flex-col gap-2">
                  <button type="button" onClick={() => setEditing(p)} className={ghostButtonClass} aria-label={`تعديل ${p.title}`}><Edit size={14} /></button>
                  <button type="button" onClick={() => remove(p)} className={`${ghostButtonClass} text-rose-600`} aria-label={`حذف ${p.title}`}><Trash2 size={14} /></button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {editing !== undefined && <ProductModal product={editing} onClose={() => setEditing(undefined)} onSaved={saved} />}
    </div>
  );
}
