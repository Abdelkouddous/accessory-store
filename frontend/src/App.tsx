import { lazy, Suspense, useEffect, useState } from 'react';
import { getShop, listProducts, listWilayas } from './api/endpoints';
import { getBaseUrl } from './api/http';
import { useResource } from './api/useResource';
import ChunkErrorBoundary from './components/ChunkErrorBoundary';
import LandingPage from './components/LandingPage';
import { useI18n } from './i18n';
import { LoadErrorScreen, LoadingScreen } from './components/StatusScreens';

// Fail fast on a misconfigured production build (VITE_API_URL missing) instead of on the first click.
getBaseUrl();

// The admin is loaded only when someone opens #admin, so customers don't download it.
const AdminApp = lazy(() => import('./components/admin/AdminApp'));

// One-time cleanup: the old localStorage-only version kept demo data under these keys (owner confirmed: demo only).
for (const key of ['dz_shop_products', 'dz_shop_orders', 'dz_shop_config', 'dz_shop_wilayas']) {
  try { localStorage.removeItem(key); } catch { /* storage unavailable: nothing to clean */ }
}

type View = 'store' | 'admin';
const viewFromHash = (): View => (window.location.hash === '#admin' ? 'admin' : 'store');

/** Everything the storefront needs, loaded in parallel. The server is the only source of truth. */
async function loadStore() {
  const [shop, products, wilayas] = await Promise.all([
    getShop(),
    listProducts({ limit: 100 }),
    listWilayas(),
  ]);
  return { shop, products: products.items, wilayas };
}

export default function App() {
  const [view, setView] = useState<View>(viewFromHash);
  const { lang } = useI18n();
  const store = useResource(loadStore, [lang]); // the shop's own texts can depend on the language (demo)

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (store.data) document.title = store.data.shop.storeName;
  }, [store.data]);

  const goToStore = () => { window.location.hash = ''; setView('store'); };
  const goToAdmin = () => { window.location.hash = 'admin'; setView('admin'); };

  if (view === 'admin') {
    return (
      <ChunkErrorBoundary>
        <Suspense fallback={<LoadingScreen slow={false} />}>
          <AdminApp onBackToStore={goToStore} />
        </Suspense>
      </ChunkErrorBoundary>
    );
  }
  if (!store.data && store.error) return <LoadErrorScreen message={store.error.message} onRetry={store.reload} />;
  if (!store.data) return <LoadingScreen slow={store.slow} />;

  return (
    <LandingPage
      products={store.data.products}
      config={store.data.shop}
      wilayas={store.data.wilayas}
      onGoToAdmin={goToAdmin}
      onReload={store.reload}
    />
  );
}
