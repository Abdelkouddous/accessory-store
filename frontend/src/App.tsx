import { useEffect, useState } from 'react';
import { getShop, listProducts, listWilayas } from './api/endpoints';
import { getBaseUrl } from './api/http';
import { useResource } from './api/useResource';
import AdminInterimNotice from './components/AdminInterimNotice';
import LandingPage from './components/LandingPage';
import { LoadErrorScreen, LoadingScreen } from './components/StatusScreens';

// Fail fast on a misconfigured production build (VITE_API_URL missing) instead of on the first click.
getBaseUrl();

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
  const store = useResource(loadStore);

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

  if (view === 'admin') return <AdminInterimNotice onBack={goToStore} />;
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
