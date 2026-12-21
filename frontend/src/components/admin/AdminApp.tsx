import { LogOut, MapPin, Package, Settings, ShoppingBag, Store } from 'lucide-react';
import { useState } from 'react';
import { getShop, getStats } from '../../api/endpoints';
import { useAdminSession } from '../../api/session';
import { useResource } from '../../api/useResource';
import LoginForm from './LoginForm';
import OrdersTab from './OrdersTab';
import ProductsTab from './ProductsTab';
import SettingsTab from './SettingsTab';
import ShippingTab from './ShippingTab';
import StatsCards from './StatsCards';
import { ErrorBox, Spinner } from './ui';

type Tab = 'orders' | 'products' | 'shipping' | 'settings';
const TABS: { id: Tab; label: string; icon: typeof ShoppingBag }[] = [
  { id: 'orders', label: 'الطلبات', icon: ShoppingBag },
  { id: 'products', label: 'المنتجات', icon: Package },
  { id: 'shipping', label: 'أسعار التوصيل', icon: MapPin },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
];

function Dashboard({ email, onLogout, onBackToStore }: { email?: string; onLogout: () => void; onBackToStore: () => void }) {
  const [tab, setTab] = useState<Tab>('orders');
  const stats = useResource(getStats);
  const shop = useResource(getShop);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white sticky top-0 z-40 shadow-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Settings size={20} className="text-indigo-400 shrink-0" aria-hidden="true" />
            <span className="font-black truncate">{shop.data?.storeName ?? 'لوحة التحكم'}</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {email && <span dir="ltr" className="hidden sm:inline text-slate-400">{email}</span>}
            <button type="button" onClick={onBackToStore} className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-slate-800 font-bold"><Store size={14} aria-hidden="true" />المتجر</button>
            <button type="button" onClick={onLogout} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-600 font-bold"><LogOut size={14} aria-hidden="true" />خروج</button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {stats.error && !stats.data && <ErrorBox message={stats.error.message} onRetry={stats.reload} />}
        {stats.data ? <StatsCards stats={stats.data} /> : !stats.error && <Spinner />}

        <nav aria-label="أقسام لوحة التحكم" className="flex gap-2 overflow-x-auto">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap ${tab === id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
              <Icon size={16} aria-hidden="true" />{label}
            </button>
          ))}
        </nav>

        {tab === 'orders' && <OrdersTab onChanged={stats.reload} />}
        {tab === 'products' && <ProductsTab onChanged={stats.reload} />}
        {tab === 'shipping' && <ShippingTab />}
        {tab === 'settings' && (shop.data
          ? <SettingsTab shop={shop.data} onSaved={() => shop.reload()} />
          : shop.error ? <ErrorBox message={shop.error.message} onRetry={shop.reload} /> : <Spinner />)}
      </main>
    </div>
  );
}

/** Admin entry point (lazy-loaded at #admin). Before login it renders only the form and loads no admin data. */
export default function AdminApp({ onBackToStore }: { onBackToStore: () => void }) {
  const { session, status, notice, login, logout } = useAdminSession();
  if (status === 'checking') return <div dir="rtl" className="min-h-screen bg-slate-900"><Spinner label="جارٍ التحقق من الجلسة…" /></div>;
  if (status === 'signed-out' || !session) return <LoginForm onLogin={login} onBackToStore={onBackToStore} notice={notice} />;
  return <Dashboard email={session.email} onLogout={logout} onBackToStore={onBackToStore} />;
}
