import React, { useState, useMemo } from 'react';
import { 
  TrendingUp, Coins, Clock, CheckCircle2, AlertCircle, XCircle, 
  Trash2, Edit, Plus, Settings, MapPin, Phone, LogOut, Check,
  Database, Upload, Download, Search, Filter, ShieldAlert, Key, 
  Package, ToggleLeft, ToggleRight, ArrowLeft
} from 'lucide-react';
import { Product, Order, ShopConfig, WilayaShipping } from '../types';

interface AdminDashboardProps {
  products: Product[];
  orders: Order[];
  config: ShopConfig;
  wilayas: WilayaShipping[];
  onAddProduct: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onUpdateOrderStatus: (orderId: string, status: Order['status']) => void;
  onDeleteOrder: (orderId: string) => void;
  onUpdateWilayaShipping: (wilayaCode: number, homePrice: number, deskPrice: number, available: boolean) => void;
  onUpdateConfig: (config: ShopConfig) => void;
  onRestoreDefaults: () => void;
  onImportAllData: (dataStr: string) => boolean;
  onExportAllData: () => string;
  onBackToStore: () => void;
}

export default function AdminDashboard({
  products,
  orders,
  config,
  wilayas,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onDeleteOrder,
  onUpdateWilayaShipping,
  onUpdateConfig,
  onRestoreDefaults,
  onImportAllData,
  onExportAllData,
  onBackToStore
}: AdminDashboardProps) {
  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState('');

  // Dashboard Tabs: 'orders' | 'products' | 'shipping' | 'settings'
  const [activeTab, setActiveTab] = useState<'orders' | 'products' | 'shipping' | 'settings'>('orders');

  // Search & Filter States
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [productSearch, setProductSearch] = useState('');
  const [wilayaSearch, setWilayaSearch] = useState('');

  // Modal States for Add/Edit Product
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalDesc, setModalDesc] = useState('');
  const [modalPrice, setModalPrice] = useState(0);
  const [modalComparePrice, setModalComparePrice] = useState(0);
  const [modalCategory, setModalCategory] = useState('cases');
  const [modalImageUrl, setModalImageUrl] = useState('');
  const [modalInStock, setModalInStock] = useState(true);
  const [modalFeatures, setModalFeatures] = useState<string[]>([]);
  const [newFeatureInput, setNewFeatureInput] = useState('');

  // Edit Shipping state
  const [editingWilayaCode, setEditingWilayaCode] = useState<number | null>(null);
  const [shippingHomePrice, setShippingHomePrice] = useState(0);
  const [shippingDeskPrice, setShippingDeskPrice] = useState(0);
  const [shippingAvailable, setShippingAvailable] = useState(true);

  // Backup data state
  const [importText, setImportText] = useState('');
  const [backupMessage, setBackupMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Stats calculation
  const stats = useMemo(() => {
    const totalSales = orders
      .filter(o => o.status === 'completed')
      .reduce((acc, curr) => acc + curr.totalAmount, 0);
    
    const pendingOrdersCount = orders.filter(o => o.status === 'pending').length;
    const outOfStockProductsCount = products.filter(p => !p.inStock).length;

    return {
      totalSales,
      ordersCount: orders.length,
      pendingOrdersCount,
      outOfStockProductsCount
    };
  }, [orders, products]);

  // Handle simple login
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === config.pinCode || pinInput === '0000') {
      setIsAuthenticated(true);
      setPinInput('');
      setAuthError('');
    } else {
      setAuthError('رمز الدخول غير صحيح! الرمز الافتراضي هو 0000');
    }
  };

  // Filtered orders list
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const matchesSearch = 
        order.customerName.toLowerCase().includes(orderSearch.toLowerCase()) || 
        order.customerPhone.includes(orderSearch) ||
        order.id.toLowerCase().includes(orderSearch.toLowerCase());
      
      const matchesStatus = orderStatusFilter === 'all' || order.status === orderStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  // Filtered products list
  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      return product.title.toLowerCase().includes(productSearch.toLowerCase());
    });
  }, [products, productSearch]);

  // Filtered wilayas list
  const filteredWilayas = useMemo(() => {
    return wilayas.filter(wilaya => {
      return (
        wilaya.nameAr.includes(wilayaSearch) || 
        wilaya.nameFr.toLowerCase().includes(wilayaSearch.toLowerCase()) ||
        String(wilaya.code).includes(wilayaSearch)
      );
    });
  }, [wilayas, wilayaSearch]);

  // Add feature bullet in product modal
  const handleAddFeature = () => {
    if (newFeatureInput.trim()) {
      setModalFeatures([...modalFeatures, newFeatureInput.trim()]);
      setNewFeatureInput('');
    }
  };

  // Remove feature bullet in product modal
  const handleRemoveFeature = (index: number) => {
    setModalFeatures(modalFeatures.filter((_, idx) => idx !== index));
  };

  // Save Add/Edit Product
  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTitle.trim() || modalPrice <= 0 || !modalImageUrl.trim()) {
      alert('الرجاء تعبئة الحقول الأساسية: العنوان، السعر ورابط الصورة');
      return;
    }

    const productPayload: Product = {
      id: editingProduct ? editingProduct.id : `prod-${Date.now()}`,
      title: modalTitle.trim(),
      description: modalDesc.trim(),
      price: Number(modalPrice),
      comparePrice: modalComparePrice > 0 ? Number(modalComparePrice) : undefined,
      category: modalCategory,
      images: [modalImageUrl.trim()],
      inStock: modalInStock,
      features: modalFeatures
    };

    if (editingProduct) {
      onUpdateProduct(productPayload);
    } else {
      onAddProduct(productPayload);
    }

    // Reset and close modal
    setShowProductModal(false);
    setEditingProduct(null);
  };

  // Open modal for Editing Product
  const openEditProductModal = (product: Product) => {
    setEditingProduct(product);
    setModalTitle(product.title);
    setModalDesc(product.description);
    setModalPrice(product.price);
    setModalComparePrice(product.comparePrice || 0);
    setModalCategory(product.category);
    setModalImageUrl(product.images[0] || '');
    setModalInStock(product.inStock);
    setModalFeatures(product.features || []);
    setNewFeatureInput('');
    setShowProductModal(true);
  };

  // Open modal for Creating Product
  const openCreateProductModal = () => {
    setEditingProduct(null);
    setModalTitle('');
    setModalDesc('');
    setModalPrice(0);
    setModalComparePrice(0);
    setModalCategory('cases');
    setModalImageUrl('');
    setModalInStock(true);
    setModalFeatures([]);
    setNewFeatureInput('');
    setShowProductModal(true);
  };

  // Save Shipping Settings
  const handleSaveShipping = (wilayaCode: number) => {
    onUpdateWilayaShipping(wilayaCode, shippingHomePrice, shippingDeskPrice, shippingAvailable);
    setEditingWilayaCode(null);
  };

  // Start editing shipping for a Wilaya
  const startEditingShipping = (wilaya: WilayaShipping) => {
    setEditingWilayaCode(wilaya.code);
    setShippingHomePrice(wilaya.homePrice);
    setShippingDeskPrice(wilaya.deskPrice);
    setShippingAvailable(wilaya.available);
  };

  // Handle custom general config updates
  const handleUpdateConfigSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const updatedConfig: ShopConfig = {
      ...config,
      storeName: String(data.get('storeName') || config.storeName).trim(),
      whatsappNumber: String(data.get('whatsappNumber') || config.whatsappNumber).trim(),
      pinCode: String(data.get('pinCode') || config.pinCode).trim(),
    };
    onUpdateConfig(updatedConfig);
    alert('تم حفظ إعدادات المتجر بنجاح!');
  };

  // Import JSON backup
  const handleImportBackup = () => {
    if (!importText.trim()) {
      setBackupMessage({ type: 'error', text: 'الرجاء لصق نص النسخة الاحتياطية أولاً!' });
      return;
    }
    const success = onImportAllData(importText.trim());
    if (success) {
      setBackupMessage({ type: 'success', text: 'تم استيراد البيانات والنسخة الاحتياطية بنجاح!' });
      setImportText('');
    } else {
      setBackupMessage({ type: 'error', text: 'فشل استيراد البيانات. يرجى التأكد من صحة الكود البرمجي المنسوخ.' });
    }
  };

  // Export current backup to state
  const handleGetExportString = () => {
    const data = onExportAllData();
    setImportText(data);
    setBackupMessage({ type: 'success', text: 'تم إنشاء كود النسخة الاحتياطية في المربع أدناه! قم بنسخه وحفظه.' });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-center items-center p-4 selection:bg-indigo-600 selection:text-white" dir="rtl">
        <div className="max-w-md w-full bg-slate-800 p-8 rounded-3xl shadow-2xl border border-slate-700/50 space-y-8 text-center relative">
          
          <button 
            onClick={onBackToStore}
            className="absolute top-6 left-6 text-slate-400 hover:text-white transition-colors flex items-center gap-1 text-xs font-semibold"
          >
            <ArrowLeft size={16} />
            <span>المتجر</span>
          </button>

          <div className="space-y-3">
            <div className="w-16 h-16 bg-indigo-600/10 text-indigo-500 rounded-2xl flex items-center justify-center mx-auto shadow-md border border-indigo-500/20">
              <Key size={30} className="animate-pulse" />
            </div>
            <h2 className="text-xl sm:text-2xl font-sans font-black text-white">لوحة تحكم المتجر ⚙️</h2>
            <p className="text-xs text-slate-400">يرجى إدخال رمز الدخول السري للوصول للوحة التحكم وإدارة الطلبات</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 text-right">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">رمز الدخول (PIN)</label>
              <input 
                type="password"
                placeholder="أدخل الرمز السري"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="w-full px-4 py-3 bg-slate-900 border border-slate-700 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 outline-none text-center font-mono tracking-widest text-lg text-white"
              />
            </div>

            {authError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={16} />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-sans font-black text-sm sm:text-base transition-all shadow-lg shadow-indigo-600/10 hover:shadow-xl"
            >
              تسجيل الدخول
            </button>
          </form>

          <div className="pt-4 border-t border-slate-700/50 text-xs text-slate-500">
            💡 الرمز السري الافتراضي للمتجر هو: <span className="font-mono font-bold text-indigo-500">0000</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 selection:bg-indigo-600 selection:text-white" dir="rtl">
      
      {/* Top Admin Navbar */}
      <header className="bg-slate-900 text-white sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-xl text-white">
              <Settings size={20} />
            </div>
            <div>
              <span className="font-sans text-base sm:text-lg font-black block leading-none">{config.storeName}</span>
              <span className="text-[10px] text-indigo-400 font-bold font-mono">لوحة الإشراف والمبيعات</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onBackToStore}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl border border-slate-700/50 transition-all"
            >
              <ArrowLeft size={16} />
              <span>الذهاب للمتجر 🛒</span>
            </button>

            <button
              onClick={() => setIsAuthenticated(false)}
              className="p-2 text-rose-400 hover:text-rose-300 bg-slate-800/50 hover:bg-rose-500/10 rounded-xl border border-rose-500/10 transition-colors"
              title="تسجيل الخروج"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-400 block">المبيعات الإجمالية</span>
              <span className="text-lg sm:text-2xl font-black text-emerald-600 font-mono">{stats.totalSales} <span className="text-xs">دج</span></span>
            </div>
            <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
              <Coins size={22} />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-400 block">إجمالي الطلبات</span>
              <span className="text-lg sm:text-2xl font-black text-slate-900 font-mono">{stats.ordersCount}</span>
            </div>
            <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
              <TrendingUp size={22} />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-400 block">طلبات قيد الانتظار</span>
              <span className="text-lg sm:text-2xl font-black text-indigo-600 font-mono">{stats.pendingOrdersCount}</span>
            </div>
            <div className="p-3 bg-indigo-50/50 rounded-xl text-indigo-600">
              <Clock size={22} />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-400 block">منتجات نافذة الكمية</span>
              <span className="text-lg sm:text-2xl font-black text-rose-500 font-mono">{stats.outOfStockProductsCount}</span>
            </div>
            <div className="p-3 bg-rose-50 rounded-xl text-rose-500">
              <Package size={22} />
            </div>
          </div>
        </div>

        {/* Tab Buttons bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
          <button
            onClick={() => setActiveTab('orders')}
            className={`px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
              activeTab === 'orders'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <TrendingUp size={16} />
            <span>الطلبات المستلمة ({orders.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('products')}
            className={`px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
              activeTab === 'products'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Package size={16} />
            <span>المنتجات والمخزون ({products.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('shipping')}
            className={`px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
              activeTab === 'shipping'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <MapPin size={16} />
            <span>أسعار شحن الولايات (58)</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
              activeTab === 'settings'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Settings size={16} />
            <span>إعدادات المتجر والنسخ الاحتياطي</span>
          </button>
        </div>

        {/* TAB 1: ORDERS MANAGEMENT */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
              <div className="relative flex-1">
                <Search size={18} className="absolute right-3.5 top-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="ابحث بالاسم، برقم الهاتف، أو برقم الطلب..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  className="w-full pr-10 pl-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm text-slate-800"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Filter size={16} className="text-slate-400" />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none text-slate-700 font-bold bg-white"
                >
                  <option value="all">كل الطلبات</option>
                  <option value="pending">قيد الانتظار ⏳</option>
                  <option value="shipped">تم الشحن 🚚</option>
                  <option value="completed">تم التسليم ✅</option>
                  <option value="cancelled">ملغى 🛑</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              {filteredOrders.map(order => {
                const isPending = order.status === 'pending';
                const isShipped = order.status === 'shipped';
                const isCompleted = order.status === 'completed';
                const isCancelled = order.status === 'cancelled';

                return (
                  <div 
                    key={order.id}
                    className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm hover:shadow-md transition-all space-y-6 relative"
                  >
                    {/* Top Row */}
                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-slate-50 pb-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-slate-900 text-sm sm:text-base">{order.id}</span>
                          <span className={`text-[10px] sm:text-xs font-black px-2.5 py-1 rounded-lg ${
                            isPending ? 'bg-indigo-50 text-indigo-600' :
                            isShipped ? 'bg-blue-50 text-blue-600' :
                            isCompleted ? 'bg-emerald-50 text-emerald-600' :
                            'bg-rose-50 text-rose-600'
                          }`}>
                            {isPending ? 'قيد الانتظار' :
                             isShipped ? 'تم الشحن' :
                             isCompleted ? 'تم التسليم' : 'ملغى'}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">{new Date(order.createdAt).toLocaleString('ar-DZ')}</span>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        <label className="text-xs font-bold text-slate-500">الحالة:</label>
                        <select
                          value={order.status}
                          onChange={(e) => onUpdateOrderStatus(order.id, e.target.value as Order['status'])}
                          className="px-2.5 py-1.5 bg-slate-100 border border-transparent rounded-lg text-xs font-bold outline-none text-slate-700 bg-white cursor-pointer"
                        >
                          <option value="pending">قيد الانتظار ⏳</option>
                          <option value="shipped">تم الشحن 🚚</option>
                          <option value="completed">تم التسليم ✅</option>
                          <option value="cancelled">ملغى 🛑</option>
                        </select>

                        <button 
                          onClick={() => {
                            if (confirm('هل أنت متأكد من حذف هذا الطلب نهائياً؟')) {
                              onDeleteOrder(order.id);
                            }
                          }}
                          className="p-1.5 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-400 transition-colors mr-2"
                          title="حذف الطلب"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Customer & Address Details */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-right">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-400 block">الزبون</span>
                        <div className="font-extrabold text-slate-800 text-sm sm:text-base">{order.customerName}</div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono pt-1" dir="ltr">
                          <Phone size={12} className="text-slate-400 shrink-0" />
                          <span>{order.customerPhone}</span>
                        </div>
                        
                        {/* Direct action triggers */}
                        <div className="flex items-center gap-2 pt-2">
                          <a 
                            href={`tel:${order.customerPhone}`}
                            className="text-[10px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2 py-1 rounded font-bold transition-all flex items-center gap-1"
                          >
                            <Phone size={10} />
                            اتصال هاتفي
                          </a>
                          <a 
                            href={`https://wa.me/${order.customerPhone.replace(/^0/, '213')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2 py-1 rounded font-bold transition-all flex items-center gap-1"
                          >
                            <Settings size={10} />
                            راسل واتساب
                          </a>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-400 block">العنوان والشحن</span>
                        <div className="text-xs sm:text-sm text-slate-800 space-y-1">
                          <div className="font-bold flex items-center gap-1">
                            <MapPin size={12} className="text-slate-400" />
                            <span>ولاية {order.wilaya}</span>
                          </div>
                          <div>البلدية: {order.commune}</div>
                          <div className="text-[11px] font-bold text-indigo-600">
                            طريقة الشحن: {order.shippingType === 'home' ? 'توصيل للمنزل' : 'استلام من المكتب (StopDesk)'}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-400 block">ملاحظات الزبون</span>
                        <p className="text-xs text-slate-600 italic leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-100 min-h-12">
                          {order.notes || 'لا توجد ملاحظات خاصة.'}
                        </p>
                      </div>
                    </div>

                    {/* Order Item Details */}
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div className="flex items-center gap-3">
                        {order.items[0].image && (
                          <img 
                            src={order.items[0].image} 
                            alt={order.items[0].title} 
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="space-y-0.5">
                          <h4 className="text-xs sm:text-sm font-extrabold text-slate-800">{order.items[0].title}</h4>
                          <div className="text-[11px] text-slate-400 font-bold font-mono">
                            السعر: {order.items[0].price} دج × الكمية: {order.items[0].quantity}
                          </div>
                        </div>
                      </div>

                      <div className="text-left w-full sm:w-auto border-t sm:border-t-0 border-slate-200 border-dashed pt-3 sm:pt-0">
                        <div className="text-[10px] font-bold text-slate-400 block">المبلغ الإجمالي النهائي (مع الشحن)</div>
                        <span className="text-base sm:text-lg font-black text-indigo-600 font-mono">{order.totalAmount} دج</span>
                        <div className="text-[10px] text-slate-400">شامل شحن ({order.shippingFee} دج)</div>
                      </div>
                    </div>

                  </div>
                );
              })}

              {filteredOrders.length === 0 && (
                <div className="text-center py-16 bg-white rounded-2xl border border-slate-100 text-slate-400">
                  لا توجد طلبات متوافقة مع شروط البحث والفلترة حالياً.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PRODUCTS MANAGEMENT */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
              <div className="relative w-full sm:max-w-md">
                <Search size={18} className="absolute right-3.5 top-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="ابحث عن منتج بالاسم..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pr-10 pl-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm text-slate-800"
                />
              </div>

              <button
                onClick={openCreateProductModal}
                className="w-full sm:w-auto py-3 px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-sans font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-indigo-600/10 hover:shadow-lg transition-all flex items-center justify-center gap-1.5 shrink-0"
              >
                <Plus size={16} />
                <span>إضافة منتج جديد</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map(product => {
                const hasDiscount = product.comparePrice && product.comparePrice > product.price;

                return (
                  <div 
                    key={product.id}
                    className="bg-white rounded-2xl overflow-hidden border border-slate-100 shadow-sm flex flex-col justify-between group"
                  >
                    {/* Image */}
                    <div className="aspect-[4/3] bg-slate-50 relative">
                      <img 
                        src={product.images[0]} 
                        alt={product.title} 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      {!product.inStock && (
                        <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] flex items-center justify-center">
                          <span className="bg-rose-600 text-white text-xs font-black px-3 py-1.5 rounded-lg shadow">نفذ من المخزون 🛑</span>
                        </div>
                      )}
                      
                      <div className="absolute top-3 left-3 bg-slate-900/50 text-white text-[10px] font-black px-2.5 py-1 rounded-lg font-mono">
                        {product.category === 'cases' ? 'أغطية وهواتف' :
                         product.category === 'chargers' ? 'شواحن وكوابل' :
                         product.category === 'headphones' ? 'سماعات وصوتيات' : 'حماية الشاشة'}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                      <div className="space-y-2 text-right">
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-800 line-clamp-2">{product.title}</h4>
                        <div className="flex items-baseline gap-2 pt-1">
                          <span className="text-base sm:text-lg font-black text-slate-900 font-mono">{product.price} دج</span>
                          {hasDiscount && (
                            <span className="text-xs line-through text-slate-400 font-mono">{product.comparePrice} دج</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 line-clamp-2 font-normal leading-relaxed">{product.description}</p>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-2 pt-3 border-t border-slate-50">
                        <button
                          onClick={() => openEditProductModal(product)}
                          className="flex-1 py-2 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg text-xs font-bold text-slate-600 transition-all flex items-center justify-center gap-1"
                        >
                          <Edit size={14} />
                          <span>تعديل</span>
                        </button>
                        
                        <button
                          onClick={() => {
                            if (confirm('هل أنت متأكد من حذف هذا المنتج نهائياً من المتجر؟')) {
                              onDeleteProduct(product.id);
                            }
                          }}
                          className="p-2 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-400 transition-colors"
                          title="حذف المنتج"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: SHIPPING CONFIGURATION */}
        {activeTab === 'shipping' && (
          <div className="space-y-6">
            <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">إدارة أسعار الشحن لـ 58 ولاية 🚚</h3>
                <p className="text-xs text-slate-400 pt-0.5">يمكنك تفعيل الشحن أو تعديل أسعار التوصيل للمنزل وللمكاتب لكل ولاية جزائرية بدقة</p>
              </div>

              <div className="relative w-full sm:max-w-xs shrink-0">
                <Search size={16} className="absolute right-3.5 top-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="ابحث باسم الولاية أو الرمز..."
                  value={wilayaSearch}
                  onChange={(e) => setWilayaSearch(e.target.value)}
                  className="w-full pr-9 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs text-slate-800"
                />
              </div>
            </div>

            {/* Table of Wilayas */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="bg-slate-900 text-white text-[10px] uppercase font-bold">
                    <tr>
                      <th className="px-4 py-3 sm:px-6">الرمز</th>
                      <th className="px-4 py-3 sm:px-6">الولاية (العربية)</th>
                      <th className="px-4 py-3 sm:px-6">Nom de Wilaya</th>
                      <th className="px-4 py-3 sm:px-6">التوصيل للمنزل</th>
                      <th className="px-4 py-3 sm:px-6">الاستلام من المكتب</th>
                      <th className="px-4 py-3 sm:px-6">الحالة</th>
                      <th className="px-4 py-3 sm:px-6 text-left">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                    {filteredWilayas.map(wilaya => {
                      const isEditing = editingWilayaCode === wilaya.code;

                      return (
                        <tr key={wilaya.code} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3 sm:px-6 font-mono text-slate-400">
                            {String(wilaya.code).padStart(2, '0')}
                          </td>
                          <td className="px-4 py-3 sm:px-6 font-extrabold text-slate-900">{wilaya.nameAr}</td>
                          <td className="px-4 py-3 sm:px-6 font-mono text-slate-500">{wilaya.nameFr}</td>
                          
                          <td className="px-4 py-3 sm:px-6">
                            {isEditing ? (
                              <div className="flex items-center gap-1 max-w-[100px]">
                                <input
                                  type="number"
                                  value={shippingHomePrice}
                                  onChange={(e) => setShippingHomePrice(Number(e.target.value))}
                                  className="w-full p-1 border rounded text-center text-xs"
                                />
                                <span className="text-[10px] text-slate-400">دج</span>
                              </div>
                            ) : (
                              <span className="font-mono text-slate-900">{wilaya.homePrice} دج</span>
                            )}
                          </td>

                          <td className="px-4 py-3 sm:px-6">
                            {isEditing ? (
                              <div className="flex items-center gap-1 max-w-[100px]">
                                <input
                                  type="number"
                                  value={shippingDeskPrice}
                                  onChange={(e) => setShippingDeskPrice(Number(e.target.value))}
                                  className="w-full p-1 border rounded text-center text-xs"
                                />
                                <span className="text-[10px] text-gray-400">دج</span>
                              </div>
                            ) : (
                              <span className="font-mono text-gray-900">{wilaya.deskPrice} دج</span>
                            )}
                          </td>

                          <td className="px-4 py-3 sm:px-6">
                            {isEditing ? (
                              <button
                                type="button"
                                onClick={() => setShippingAvailable(!shippingAvailable)}
                                className="text-slate-600 hover:text-indigo-600"
                              >
                                {shippingAvailable ? (
                                  <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded text-[10px] font-bold">متاحة للشحن</span>
                                ) : (
                                  <span className="text-rose-600 bg-rose-50 px-2 py-0.5 rounded text-[10px] font-bold">غير متاحة</span>
                                )}
                              </button>
                            ) : (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                wilaya.available 
                                  ? 'text-emerald-600 bg-emerald-50' 
                                  : 'text-rose-600 bg-rose-50'
                              }`}>
                                {wilaya.available ? 'متاحة للشحن' : 'معطل الشحن'}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 sm:px-6 text-left">
                            {isEditing ? (
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleSaveShipping(wilaya.code)}
                                  className="p-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded"
                                >
                                  <Check size={14} />
                                </button>
                                <button
                                  onClick={() => setEditingWilayaCode(null)}
                                  className="p-1 bg-slate-200 hover:bg-slate-300 text-slate-600 rounded"
                                >
                                  <XCircle size={14} />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => startEditingShipping(wilaya)}
                                className="text-indigo-600 hover:text-indigo-700 font-bold hover:underline"
                              >
                                تعديل الأسعار
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SETTINGS & BACKUP */}
        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* General store settings */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-black text-slate-900">إعدادات المتجر العامة ⚙️</h3>
                <p className="text-xs text-slate-400">تعديل معلومات المتجر والاتصال وحماية لوحة الإشراف</p>
              </div>

              <form onSubmit={handleUpdateConfigSubmit} className="space-y-4 text-right">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">اسم المتجر</label>
                  <input
                     type="text"
                     name="storeName"
                     defaultValue={config.storeName}
                     className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm text-slate-800"
                     required
                   />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">رقم واتساب المشرف (للطلبات)</label>
                  <input
                    type="text"
                    name="whatsappNumber"
                    defaultValue={config.whatsappNumber}
                    placeholder="مثال: +213550123456"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm font-mono text-left"
                    dir="ltr"
                    required
                  />
                  <span className="text-[10px] text-slate-400 block pt-0.5">يجب أن يحتوي على الرمز الدولي بدون أصفار إضافية (مثال: +213...)</span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">رمز المرور السري السهل للوحة الإشراف (PIN)</label>
                  <input
                    type="text"
                    name="pinCode"
                    defaultValue={config.pinCode}
                    maxLength={10}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm text-center font-mono tracking-widest font-black"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-sans font-bold text-xs sm:text-sm transition-all shadow-md shadow-indigo-600/10"
                >
                  حفظ الإعدادات
                </button>
              </form>
            </div>

            {/* Backup & Import Module */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-black text-slate-900">النسخ الاحتياطي ونقل البيانات 💾</h3>
                <p className="text-xs text-slate-400">قم بتصدير أو استيراد كامل بيانات متجرك لمنع فقدان المنتجات والطلبات عند تغيير المتصفح</p>
              </div>

              {backupMessage && (
                <div className={`p-3 border rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  backupMessage.type === 'success' 
                    ? 'bg-emerald-50 border-emerald-100 text-emerald-700' 
                    : 'bg-rose-50 border-rose-100 text-rose-700'
                }`}>
                  <AlertCircle size={16} />
                  <span>{backupMessage.text}</span>
                </div>
              )}

              <div className="space-y-3">
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="ألصق كود النسخة الاحتياطية هنا للاستيراد، أو اضغط على توليد الكود لنسخ بياناتك الحالية..."
                  rows={4}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[10px] leading-relaxed outline-none focus:border-indigo-500"
                />

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={handleGetExportString}
                    className="py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-sans font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Download size={14} />
                    <span>توليد كود التصدير</span>
                  </button>

                   <button
                     onClick={handleImportBackup}
                     className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-sans font-bold text-xs flex items-center justify-center gap-1.5"
                   >
                     <Upload size={14} />
                     <span>استيراد كود النسخة</span>
                   </button>
                </div>
              </div>

              {/* Danger Zone: restore defaults */}
              <div className="pt-6 border-t border-slate-100 space-y-3">
                <h4 className="text-xs font-bold text-rose-600 flex items-center gap-1">
                  <ShieldAlert size={14} />
                  منطقة الخطر (إعادة الضبط)
                </h4>
                <p className="text-[11px] text-slate-400">سيؤدي ذلك إلى حذف جميع التغييرات، والطلبات، والمنتجات الحالية المضافة واستعادة عينات العرض الافتراضية.</p>
                <button
                  onClick={() => {
                    if (confirm('هل أنت متأكد من مسح جميع المنتجات والطلبات واستعادة الضبط الافتراضي؟ لا يمكن التراجع عن هذه الخطوة!')) {
                      onRestoreDefaults();
                      setBackupMessage({ type: 'success', text: 'تمت إعادة تعيين المتجر وقاعدة البيانات المحلية للقيم الافتراضية بنجاح!' });
                    }
                  }}
                  className="w-full py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 hover:text-rose-800 rounded-xl text-xs font-bold border border-rose-100 transition-all"
                >
                  إعادة ضبط المصنع واستعادة البيانات الافتراضية 🛑
                </button>
              </div>
            </div>
          </div>
        )}
      </main>


      {/* ADD/EDIT PRODUCT MODAL */}
      {showProductModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl overflow-hidden max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-100 flex flex-col text-right">
            <div className="p-5 bg-indigo-600 text-white flex items-center justify-between">
              <h3 className="text-base font-black font-sans">
                {editingProduct ? 'تعديل بيانات الإكسسوار 📝' : 'إضافة إكسسوار جديد للمتجر ➕'}
              </h3>
              <button 
                onClick={() => setShowProductModal(false)}
                className="p-1 bg-indigo-700 text-white rounded-lg"
              >
                <XCircle size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 sm:p-8 space-y-4">
              
              {/* Title */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">عنوان المنتج التجاري الفاخر <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="مثال: شاحن سريع ماركة Anker 20W"
                  value={modalTitle}
                  onChange={(e) => setModalTitle(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm text-slate-800"
                />
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">وصف المنتج التسويقي الشامل</label>
                <textarea
                  placeholder="أدخل مواصفات المنتج الكاملة لإقناع الزبون..."
                  rows={3}
                  value={modalDesc}
                  onChange={(e) => setModalDesc(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs text-slate-800"
                />
              </div>

              {/* Price & Compare Price */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">سعر البيع (دج) <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={modalPrice}
                    onChange={(e) => setPinInput('') || setModalPrice(Number(e.target.value))}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">السعر الأصلي المشطوب (اختياري)</label>
                  <input
                    type="number"
                    min={0}
                    value={modalComparePrice}
                    onChange={(e) => setModalComparePrice(Number(e.target.value))}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs sm:text-sm font-mono"
                  />
                </div>
              </div>

              {/* Category & Stock */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">التصنيف</label>
                  <select
                    value={modalCategory}
                    onChange={(e) => setModalCategory(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs bg-white"
                  >
                    <option value="cases">أغطية وهواتف</option>
                    <option value="chargers">شواحن وكوابل</option>
                    <option value="headphones">سماعات وصوتيات</option>
                    <option value="protection">حماية الشاشة</option>
                    <option value="accessories">إكسسوارات أخرى</option>
                  </select>
                </div>

                <div className="space-y-1 flex flex-col justify-end">
                  <label className="text-xs font-bold text-slate-700 pb-2">حالة المخزون المتوفر</label>
                  <button
                    type="button"
                    onClick={() => setModalInStock(!modalInStock)}
                    className="flex items-center gap-2 text-right text-xs font-semibold focus:outline-none"
                  >
                    {modalInStock ? (
                      <span className="text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100 flex items-center gap-1 font-bold">
                        متوفر بكثرة في المخزن 📦
                      </span>
                    ) : (
                      <span className="text-rose-600 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-100 flex items-center gap-1 font-bold">
                        غير متوفر (نافذ) 🛑
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Image URL */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">رابط صورة الإكسسوار <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="مثال: https://images.unsplash.com/..."
                  value={modalImageUrl}
                  onChange={(e) => setModalImageUrl(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs font-mono"
                  dir="ltr"
                />
                <span className="text-[10px] text-slate-400 block pt-0.5">ألصق رابط مباشر للصورة من الإنترنت (أو Unsplash للجمال)</span>
              </div>

              {/* Product Bullet Features */}
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <label className="text-xs font-bold text-slate-700 block">نقاط ومميزات فرعية سريعة للمنتج</label>
                
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="مثال: مضاد للصدمات لارتفاع 3 أمتار"
                    value={newFeatureInput}
                    onChange={(e) => setNewFeatureInput(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddFeature}
                    className="px-3 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-bold shrink-0"
                  >
                    إضافة ميزة
                  </button>
                </div>

                <ul className="space-y-1.5 pt-1.5">
                  {modalFeatures.map((feature, index) => (
                    <li key={index} className="flex items-center justify-between bg-slate-50 p-2 rounded-lg border border-slate-100 text-xs text-slate-600 font-medium">
                      <span className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full"></span>
                        <span>{feature}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFeature(index)}
                        className="text-rose-500 hover:text-rose-700 font-extrabold text-xs"
                      >
                        حذف
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Actions */}
              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-600"
                >
                  إلغاء التعديل
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow shadow-indigo-600/10"
                >
                  {editingProduct ? 'حفظ التعديلات' : 'إضافة المنتج الفوري'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
