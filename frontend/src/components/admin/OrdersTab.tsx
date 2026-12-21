import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { listOrders, setOrderStatus } from '../../api/endpoints';
import { ApiError } from '../../api/errors';
import { NEXT_STATUSES, STATUS_LABELS } from '../../api/orderStatus';
import type { ApiOrder, OrderStatus } from '../../api/types';
import { Card, ErrorBox, errorText, ghostButtonClass, inputClass, Money, Spinner } from './ui';

const PAGE = 50;
const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  shipped: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};
const ACTION_LABEL: Record<OrderStatus, string> = {
  pending: '', shipped: 'تم الشحن', completed: 'تم التسليم والدفع', cancelled: 'إلغاء الطلب',
};

/** Orders with server-side filtering, search and paging. Only allowed status changes are offered. */
export default function OrdersTab({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<OrderStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();          // loading the list
  const [actionError, setActionError] = useState<string>(); // a status change (not cleared by reloads)
  const queryId = useRef(0); // bumps when the query changes, so stale 'load more' pages are dropped
  const [busyId, setBusyId] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

  // Debounce the search box (300 ms) so typing doesn't fire a request per key.
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let alive = true;
    queryId.current++;
    setLoading(true);
    setError(undefined);
    listOrders({ status: status === 'all' ? undefined : status, q: q || undefined, limit: PAGE, offset: 0 })
      .then((page) => { if (alive) { setOrders(page.items); setTotal(page.total); } })
      .catch((err) => { if (alive) setError(errorText(err)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [status, q, reloadTick]);

  const loadMore = async () => {
    const id = queryId.current;
    setLoading(true);
    try {
      const page = await listOrders({ status: status === 'all' ? undefined : status, q: q || undefined, limit: PAGE, offset: orders.length });
      if (id !== queryId.current) return; // filter/search changed meanwhile
      // Offsets shift when orders arrive or change status: drop rows we already show.
      setOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...page.items.filter((o) => !seen.has(o.id))];
      });
      setTotal(page.total);
    } catch (err) {
      if (id === queryId.current) setError(errorText(err));
    } finally {
      if (id === queryId.current) setLoading(false);
    }
  };

  const changeStatus = async (order: ApiOrder, next: OrderStatus) => {
    if (next === 'cancelled' && !window.confirm(`إلغاء الطلب ${order.number}؟ لا يمكن التراجع عن الإلغاء.`)) return;
    setBusyId(order.id);
    setActionError(undefined);
    try {
      const updated = await setOrderStatus(order.id, next);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      onChanged();
    } catch (err) {
      setActionError(errorText(err));
      if (err instanceof ApiError && err.status === 409) { // someone else changed it: show the truth
        setReloadTick((t) => t + 1);
        onChanged();
      }
    } finally {
      setBusyId(undefined);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute right-3 top-3 text-slate-400" aria-hidden="true" />
          <label htmlFor="order-search" className="sr-only">بحث في الطلبات</label>
          <input id="order-search" type="search" placeholder="رقم الطلب، الاسم أو الهاتف" value={search}
            onChange={(e) => setSearch(e.target.value)} className={`${inputClass} pr-9`} />
        </div>
        <label htmlFor="order-status" className="sr-only">تصفية حسب الحالة</label>
        <select id="order-status" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | 'all')} className={`${inputClass} sm:w-48`}>
          <option value="all">كل الحالات</option>
          {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      <ErrorBox message={actionError} />
      <ErrorBox message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      {loading && orders.length === 0 ? <Spinner /> : orders.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">لا توجد طلبات</Card>
      ) : (
        <ul className={`space-y-3 ${loading ? 'opacity-60' : ''}`} aria-label="الطلبات" aria-busy={loading}>
          {orders.map((o) => (
            <li key={o.id}>
              <Card className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="font-mono font-bold text-slate-900 text-sm">{o.number}</span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${STATUS_STYLE[o.status]}`}>{STATUS_LABELS[o.status]}</span>
                  </div>
                  <time dir="ltr" className="text-xs text-slate-400" dateTime={o.createdAt}>{new Date(o.createdAt).toLocaleString('fr-DZ')}</time>
                </div>
                <div className="grid sm:grid-cols-2 gap-2 text-xs sm:text-sm text-slate-700">
                  <div><strong>{o.customerName}</strong> · <a dir="ltr" href={`tel:${o.customerPhone}`} className="font-mono text-indigo-600">{o.customerPhone}</a></div>
                  <div>{o.wilayaName} · {o.commune} · {o.shippingType === 'home' ? 'توصيل للمنزل' : 'مكتب الاستلام'}</div>
                </div>
                <ul className="text-xs text-slate-600 space-y-1">
                  {o.items.map((i, n) => (
                    <li key={n} className="flex justify-between gap-2">
                      <span>{i.quantity} × {i.title}</span><Money amount={i.lineTotal} />
                    </li>
                  ))}
                </ul>
                {o.notes && <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-2">ملاحظة: {o.notes}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-200 pt-3">
                  <div className="text-sm font-black">المجموع: <Money amount={o.totalAmount} className="text-indigo-600" />
                    <span className="text-[11px] text-slate-400 font-normal"> (التوصيل <Money amount={o.shippingFee} />)</span></div>
                  <div className="flex gap-2">
                    {NEXT_STATUSES[o.status].map((next) => (
                      <button key={next} type="button" disabled={busyId === o.id} onClick={() => changeStatus(o, next)}
                        className={next === 'cancelled' ? `${ghostButtonClass} text-rose-600 border-rose-200` : ghostButtonClass}>
                        {ACTION_LABEL[next]}
                      </button>
                    ))}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {orders.length < total && (
        <div className="text-center">
          <button type="button" disabled={loading} onClick={loadMore} className={ghostButtonClass}>عرض المزيد ({total - orders.length})</button>
        </div>
      )}
    </div>
  );
}
