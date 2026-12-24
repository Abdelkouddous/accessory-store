import { LogOut, MapPin, Package, Settings, ShoppingBag, Store } from 'lucide-react';
import { Fragment, useState } from 'react';
import { getShop, getStats } from '../../api/endpoints';
import { useAdminSession } from '../../api/session';
import { useResource } from '../../api/useResource';
import { useI18n } from '../../i18n';
import LanguageSwitcher from '../LanguageSwitcher';
import LoginForm from './LoginForm';
import OrdersTab from './OrdersTab';
import ProductsTab from './ProductsTab';
import SettingsTab from './SettingsTab';
import ShippingTab from './ShippingTab';
import StatsCards from './StatsCards';
import { ErrorBox, Spinner } from './ui';

type Tab = 'orders' | 'products' | 'shipping' | 'settings';
const TABS: { id: Tab; icon: typeof ShoppingBag }[] = [
  { id: 'orders', icon: ShoppingBag },
  { id: 'products', icon: Package },
  { id: 'shipping', icon: MapPin },
  { id: 'settings', icon: Settings },
];

function Dashboard({ email, onLogout, onBackToStore }: { email?: string; onLogout: () => void; onBackToStore: () => void }) {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Tab>('orders');
  const stats = useResource(getStats);
  const shop = useResource(getShop, [lang]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white sticky top-0 z-40 shadow-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Settings size={20} className="text-indigo-400 shrink-0" aria-hidden="true" />
            <span className="font-black truncate">{shop.data?.storeName ?? t.admin.title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs">
            <LanguageSwitcher dark />
            {email && <span dir="ltr" className="hidden sm:inline text-slate-400">{email}</span>}
            <button type="button" onClick={onBackToStore} aria-label={t.admin.store} className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-slate-800 font-bold"><Store size={14} aria-hidden="true" /><span className="hidden sm:inline">{t.admin.store}</span></button>
            <button type="button" onClick={onLogout} aria-label={t.admin.logout} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-600 font-bold"><LogOut size={14} aria-hidden="true" /><span className="hidden sm:inline">{t.admin.logout}</span></button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {stats.error && !stats.data && <ErrorBox message={stats.error.message} onRetry={stats.reload} />}
        {stats.data ? <StatsCards stats={stats.data} /> : !stats.error && <Spinner />}

        <nav aria-label={t.admin.sections} className="flex gap-2 overflow-x-auto">
          {TABS.map(({ id, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap ${tab === id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
              <Icon size={16} aria-hidden="true" />{t.admin.tabs[id]}
            </button>
          ))}
        </nav>

        {/* A new language reloads the open section, so texts coming from the API follow it too. */}
        <Fragment key={lang}>
        {tab === 'orders' && <OrdersTab onChanged={stats.reload} />}
        {tab === 'products' && <ProductsTab onChanged={stats.reload} />}
        {tab === 'shipping' && <ShippingTab />}
        {tab === 'settings' && (shop.data
          ? <SettingsTab shop={shop.data} onSaved={() => shop.reload()} />
          : shop.error ? <ErrorBox message={shop.error.message} onRetry={shop.reload} /> : <Spinner />)}
        </Fragment>
      </main>
    </div>
  );
}

/** Admin entry point (lazy-loaded at #admin). Before login it renders only the form and loads no admin data. */
export default function AdminApp({ onBackToStore }: { onBackToStore: () => void }) {
  const { t } = useI18n();
  const { session, status, notice, login, logout } = useAdminSession();
  if (status === 'checking') return <div className="min-h-screen bg-slate-900"><Spinner label={t.admin.checkingSession} /></div>;
  if (status === 'signed-out' || !session) return <LoginForm onLogin={login} onBackToStore={onBackToStore} notice={notice} />;
  return <Dashboard email={session.email} onLogout={logout} onBackToStore={onBackToStore} />;
}
