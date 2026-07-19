import { useState, useEffect } from 'react';
import { Product, Order, ShopConfig, WilayaShipping } from './types';
import { DEFAULT_PRODUCTS } from './data/defaultProducts';
import { ALGERIAN_WILAYAS } from './data/wilayas';
import LandingPage from './components/LandingPage';
import AdminDashboard from './components/AdminDashboard';

const DEFAULT_CONFIG: ShopConfig = {
  storeName: "الفخامة لإكسسوارات الهواتف",
  whatsappNumber: "+213550123456",
  currency: "دج",
  allowWhatsAppOrder: true,
  allowDashboardOrder: true,
  pinCode: "0000"
};

const DEFAULT_ORDERS: Order[] = [
  {
    id: "ORD-9281-01",
    customerName: "ياسين بن مرادي",
    customerPhone: "0550123456",
    wilaya: "16 - الجزائر العاصمة",
    commune: "سيدي امحمد",
    shippingType: "home",
    shippingFee: 350,
    items: [
      {
        productId: "prod-1",
        title: "حقيبة هاتف جلدية فاخرة مع حماية الكاميرا (iPhone/Samsung)",
        price: 2400,
        quantity: 1,
        image: "https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&q=80&w=600"
      }
    ],
    totalAmount: 2750,
    status: "pending",
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(), // 2 hours ago
    notes: "يرجى إرسال غطاء بلون بني لجهاز آيفون 13 برو"
  },
  {
    id: "ORD-4109-02",
    customerName: "سعاد جلالي",
    customerPhone: "0661987654",
    wilaya: "31 - وهران",
    commune: "بير الجير",
    shippingType: "desk",
    shippingFee: 350,
    items: [
      {
        productId: "prod-3",
        title: "سماعات بلوتوث Pro مع إلغاء فعال للضوضاء (ANC) وصوت نقي",
        price: 4900,
        quantity: 1,
        image: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&q=80&w=600"
      }
    ],
    totalAmount: 5250,
    status: "completed",
    createdAt: new Date(Date.now() - 3600000 * 24).toISOString(), // 1 day ago
  },
  {
    id: "ORD-7521-03",
    customerName: "عبد القادر بلحاج",
    customerPhone: "0772456123",
    wilaya: "09 - البليدة",
    commune: "أولاد يعيش",
    shippingType: "home",
    shippingFee: 450,
    items: [
      {
        productId: "prod-2",
        title: "شاحن ذكي سريع بقوة 35 واط منفذ ثنائي USB-C + كابل مجاني",
        price: 3200,
        quantity: 1,
        image: "https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?auto=format&fit=crop&q=80&w=600"
      }
    ],
    totalAmount: 3650,
    status: "shipped",
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(), // 5 hours ago
    notes: "مع كابل شحن Type-C للآيباد"
  }
];

export default function App() {
  // Navigation: 'store' | 'admin'
  const [view, setView] = useState<'store' | 'admin'>('store');

  // Unified States
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [config, setConfig] = useState<ShopConfig>(DEFAULT_CONFIG);
  const [wilayas, setWilayas] = useState<WilayaShipping[]>([]);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const storedProducts = localStorage.getItem('dz_shop_products');
      const storedOrders = localStorage.getItem('dz_shop_orders');
      const storedConfig = localStorage.getItem('dz_shop_config');
      const storedWilayas = localStorage.getItem('dz_shop_wilayas');

      if (storedProducts) setProducts(JSON.parse(storedProducts));
      else setProducts(DEFAULT_PRODUCTS);

      if (storedOrders) setOrders(JSON.parse(storedOrders));
      else setOrders(DEFAULT_ORDERS);

      if (storedConfig) setConfig(JSON.parse(storedConfig));
      else setConfig(DEFAULT_CONFIG);

      if (storedWilayas) setWilayas(JSON.parse(storedWilayas));
      else setWilayas(ALGERIAN_WILAYAS);
    } catch (e) {
      console.error("Failed to load local storage data:", e);
      // fallback
      setProducts(DEFAULT_PRODUCTS);
      setOrders(DEFAULT_ORDERS);
      setConfig(DEFAULT_CONFIG);
      setWilayas(ALGERIAN_WILAYAS);
    }

    // Check URL hash for direct admin routing
    if (window.location.hash === '#admin') {
      setView('admin');
    }

    // Listen to hash changes
    const handleHashChange = () => {
      if (window.location.hash === '#admin') {
        setView('admin');
      } else {
        setView('store');
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Save states to localStorage on change
  useEffect(() => {
    if (products.length > 0) {
      localStorage.setItem('dz_shop_products', JSON.stringify(products));
    }
  }, [products]);

  useEffect(() => {
    if (orders.length >= 0) {
      localStorage.setItem('dz_shop_orders', JSON.stringify(orders));
    }
  }, [orders]);

  useEffect(() => {
    localStorage.setItem('dz_shop_config', JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    if (wilayas.length > 0) {
      localStorage.setItem('dz_shop_wilayas', JSON.stringify(wilayas));
    }
  }, [wilayas]);

  // View toggles
  const navigateToAdmin = () => {
    window.location.hash = 'admin';
    setView('admin');
  };

  const navigateToStore = () => {
    window.location.hash = '';
    setView('store');
  };

  // State Handlers for Products
  const handleAddProduct = (newProduct: Product) => {
    setProducts(prev => [newProduct, ...prev]);
  };

  const handleUpdateProduct = (updatedProduct: Product) => {
    setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
  };

  const handleDeleteProduct = (id: string) => {
    setProducts(prev => prev.filter(p => p.id !== id));
  };

  // State Handlers for Orders
  const handlePlaceOrder = (newOrder: Order) => {
    setOrders(prev => [newOrder, ...prev]);
  };

  const handleUpdateOrderStatus = (orderId: string, status: Order['status']) => {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));
  };

  const handleDeleteOrder = (orderId: string) => {
    setOrders(prev => prev.filter(o => o.id !== orderId));
  };

  // State Handlers for Shipping Wilayas
  const handleUpdateWilayaShipping = (
    wilayaCode: number,
    homePrice: number,
    deskPrice: number,
    available: boolean
  ) => {
    setWilayas(prev => prev.map(w => 
      w.code === wilayaCode ? { ...w, homePrice, deskPrice, available } : w
    ));
  };

  // State Handlers for Config
  const handleUpdateConfig = (newConfig: ShopConfig) => {
    setConfig(newConfig);
  };

  // Restore defaults / Reset Database
  const handleRestoreDefaults = () => {
    localStorage.removeItem('dz_shop_products');
    localStorage.removeItem('dz_shop_orders');
    localStorage.removeItem('dz_shop_config');
    localStorage.removeItem('dz_shop_wilayas');

    setProducts(DEFAULT_PRODUCTS);
    setOrders(DEFAULT_ORDERS);
    setConfig(DEFAULT_CONFIG);
    setWilayas(ALGERIAN_WILAYAS);
  };

  // Import full JSON Backup
  const handleImportAllData = (dataStr: string): boolean => {
    try {
      const parsed = JSON.parse(dataStr);
      if (
        parsed &&
        Array.isArray(parsed.products) &&
        Array.isArray(parsed.orders) &&
        parsed.config &&
        Array.isArray(parsed.wilayas)
      ) {
        setProducts(parsed.products);
        setOrders(parsed.orders);
        setConfig(parsed.config);
        setWilayas(parsed.wilayas);

        localStorage.setItem('dz_shop_products', JSON.stringify(parsed.products));
        localStorage.setItem('dz_shop_orders', JSON.stringify(parsed.orders));
        localStorage.setItem('dz_shop_config', JSON.stringify(parsed.config));
        localStorage.setItem('dz_shop_wilayas', JSON.stringify(parsed.wilayas));
        return true;
      }
      return false;
    } catch (e) {
      console.error("Backup import failed:", e);
      return false;
    }
  };

  // Export full JSON Backup
  const handleExportAllData = (): string => {
    const backupObj = {
      products,
      orders,
      config,
      wilayas
    };
    return JSON.stringify(backupObj, null, 2);
  };

  return (
    <div className="bg-gray-50 min-h-screen">
      {view === 'admin' ? (
        <AdminDashboard
          products={products}
          orders={orders}
          config={config}
          wilayas={wilayas}
          onAddProduct={handleAddProduct}
          onUpdateProduct={handleUpdateProduct}
          onDeleteProduct={handleDeleteProduct}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onDeleteOrder={handleDeleteOrder}
          onUpdateWilayaShipping={handleUpdateWilayaShipping}
          onUpdateConfig={handleUpdateConfig}
          onRestoreDefaults={handleRestoreDefaults}
          onImportAllData={handleImportAllData}
          onExportAllData={handleExportAllData}
          onBackToStore={navigateToStore}
        />
      ) : (
        <LandingPage
          products={products}
          config={config}
          wilayas={wilayas}
          onPlaceOrder={handlePlaceOrder}
          onGoToAdmin={navigateToAdmin}
        />
      )}
    </div>
  );
}
