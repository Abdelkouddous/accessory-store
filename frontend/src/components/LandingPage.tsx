import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ShoppingBag, Truck, Shield, MapPin, Phone, 
  Check, ChevronRight, X, Sparkles, ShoppingCart, AlertCircle, Eye
} from 'lucide-react';
import { placeOrder } from '../api/endpoints';
import { ApiError, MESSAGES } from '../api/errors';
import { formatDzd } from '../api/format';
import { orderWilaya, useI18n, wilayaName } from '../i18n';
import type { ApiOrder, ApiProduct, ApiShop, ApiWilaya } from '../api/types';
import LanguageSwitcher from './LanguageSwitcher';

type Product = ApiProduct;

/** Algerian mobile, same rule as the API (normalize_dz_phone). UX only: the server's 422 is authoritative. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/[\s\-.()]/g, '');
  for (const prefix of ['+213', '00213', '213']) {
    if (d.startsWith(prefix) && d.length === prefix.length + 9) { d = '0' + d.slice(prefix.length); break; }
  }
  return /^0[567]\d{8}$/.test(d) ? d : null;
}

const MAX_QUANTITY = 20;
const CATEGORY_IDS = ['all', 'cases', 'chargers', 'headphones', 'protection'];

interface LandingPageProps {
  products: Product[];
  config: ApiShop;
  wilayas: ApiWilaya[];
  onGoToAdmin: () => void;
  /** Reload products/fees/settings from the API (after a stale-catalog error). */
  onReload?: () => void;
}

export default function LandingPage({
  products,
  config,
  wilayas,
  onGoToAdmin,
  onReload,
}: LandingPageProps) {
  const { t } = useI18n();
  // Ordering mode comes from the shop settings (ADR-0003 §5).
  const whatsAppOnly = !config.allowDashboardOrder && config.allowWhatsAppOrder;
  const orderingClosed = !config.allowDashboardOrder && !config.allowWhatsAppOrder;
  // Navigation & Category states
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  
  // Checkout & Cart states
  const [cart, setCart] = useState<{ product: Product; quantity: number } | null>(null);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  
  // Form states
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedWilayaCode, setSelectedWilayaCode] = useState<number>(16); // Default: Alger
  const [commune, setCommune] = useState('');
  const [shippingType, setShippingType] = useState<'home' | 'desk'>('home');
  const [orderNotes, setOrderNotes] = useState('');
  
  // Success order state
  const [successOrder, setSuccessOrder] = useState<ApiOrder | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const categoryName = (id: string) => t.categories[id] ?? id;

  // Filtered products
  const filteredProducts = products.filter(p => {
    if (selectedCategory === 'all') return true;
    return p.category === selectedCategory;
  });

  // Selected Wilaya shipping info
  const selectedWilaya = useMemo(() => {
    return wilayas.find(w => w.code === selectedWilayaCode) || wilayas[0];
  }, [wilayas, selectedWilayaCode]);

  // Shipping cost computation
  const shippingFee = useMemo(() => {
    if (!selectedWilaya) return 0;
    return shippingType === 'home' ? selectedWilaya.homePrice : selectedWilaya.deskPrice;
  }, [selectedWilaya, shippingType]);

  // Estimated total: catalog price + wilaya fee, both server values. The real total comes back from POST /orders.
  const totalAmount = useMemo(() => {
    if (!cart) return 0;
    return (cart.product.price * cart.quantity) + shippingFee;
  }, [cart, shippingFee]);

  // Open checkout for a product
  const handleBuyNow = (product: Product, quantity: number = 1) => {
    setCart({ product, quantity });
    setSelectedProduct(null); // close detail modal if open
    setShowCheckoutModal(true);
    setFormError('');
  };

  const waDigits = config.whatsappNumber.replace(/[^\d]/g, '');
  const whatsAppUrl = (text: string) =>
    `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(text)}`;

  // Submit order handler
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !cart) return;
    if (!selectedWilaya) {
      setFormError(t.checkout.noDelivery);
      return;
    }

    if (!customerName.trim()) {
      setFormError(t.checkout.nameRequired);
      return;
    }
    const phone = normalizePhone(customerPhone);
    if (!phone) {
      setFormError(t.fieldErrors.customer_phone);
      return;
    }
    if (!commune.trim()) {
      setFormError(t.checkout.communeRequired);
      return;
    }
    setFormError('');

    if (whatsAppOnly) {
      // Online ordering is closed: no API call (it would answer 403). The seller confirms the price.
      const w = t.whatsapp;
      const text = `*${w.newOrder(config.storeName)}* 🛍️\n\n` +
        `*${w.name}:* ${customerName.trim()}\n*${w.phone}:* ${phone}\n` +
        `*${w.wilaya}:* ${selectedWilaya.code} - ${selectedWilaya.nameAr} (${selectedWilaya.nameFr})\n*${w.commune}:* ${commune.trim()}\n` +
        `*${w.shipping}:* ${w[shippingType]}\n` +
        `-----------------------------\n*${w.product}:* ${cart.product.title}\n*${w.quantity}:* ${cart.quantity}\n` +
        `*${w.estimatedTotal}:* ${formatDzd(totalAmount)} (${w.estimateNote})\n` +
        (orderNotes.trim() ? `*${w.notes}:* ${orderNotes.trim()}\n` : '') +
        `\n🚚 *${w.cod}*`;
      window.open(whatsAppUrl(text), '_blank', 'noopener');
      setShowCheckoutModal(false);
      return;
    }

    setSubmitting(true);
    try {
      // Only ids and quantities are sent: the server prices the order (CLAUDE.md rule 1). Never retried.
      const order = await placeOrder({
        customerName: customerName.trim(),
        customerPhone: phone,
        wilayaCode: selectedWilaya.code,
        commune: commune.trim(),
        shippingType,
        items: [{ productId: cart.product.id, quantity: cart.quantity }],
        notes: orderNotes,
      });
      setSuccessOrder(order);
      setShowCheckoutModal(false);
      setCustomerName('');
      setCustomerPhone('');
      setCommune('');
      setOrderNotes('');
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : MESSAGES.generic);
      // Out of stock or deleted product: refresh the catalog so it stops showing as buyable.
      if (err instanceof ApiError && (err.status === 409 || err.message === MESSAGES.productGone)) onReload?.();
    } finally {
      setSubmitting(false);
    }
  };

  // Confirmation via WhatsApp, built ONLY from the server's order (number and amounts).
  const handleSendWhatsApp = (order: ApiOrder) => {
    const w = t.whatsapp;
    const lines = order.items.map((i) =>
      `*${w.product}:* ${i.title}\n*${w.quantity}:* ${i.quantity}\n*${w.price}:* ${formatDzd(i.unitPrice)}`).join('\n');
    const text = `*${w.newOrder(config.storeName)}* 🛍️\n\n` +
      `*${w.number}:* ${order.number}\n*${w.name}:* ${order.customerName}\n*${w.phone}:* ${order.customerPhone}\n` +
      `*${w.wilaya}:* ${orderWilaya(order, wilayas)}\n*${w.commune}:* ${order.commune}\n` +
      `*${w.shipping}:* ${w[order.shippingType]}\n` +
      `-----------------------------\n${lines}\n-----------------------------\n` +
      `*${w.delivery}:* ${formatDzd(order.shippingFee)}\n*${w.total}:* *${formatDzd(order.totalAmount)}*\n\n` +
      `🚚 *${w.cod}* (Algerian COD Order)`;
    window.open(whatsAppUrl(text), '_blank', 'noopener');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 selection:bg-indigo-600 selection:text-white">
      {orderingClosed && (
        <div role="status" className="bg-amber-50 text-amber-800 border-b border-amber-200 py-2 px-4 text-center text-xs sm:text-sm font-bold">
          {t.store.closedNotice}
        </div>
      )}
      {/* Top Banner (Algerian focus) */}
      <div className="bg-indigo-950 text-white py-2 px-4 text-center text-xs sm:text-sm font-medium tracking-wide shadow-sm z-50 relative flex items-center justify-center gap-2">
        <Sparkles size={16} className="animate-pulse text-indigo-400" />
        <span>{t.store.topBanner}</span>
      </div>

      {/* Modern Elegant Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-100 shadow-sm transition-all duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="shrink-0 p-2 sm:p-2.5 bg-indigo-600 rounded-xl text-white shadow-md shadow-indigo-600/10">
              <ShoppingBag size={22} className="sm:w-6 sm:h-6" />
            </div>
            <span className="font-sans text-[13px] leading-tight line-clamp-3 sm:text-2xl font-black tracking-tight text-slate-900">
              {config.storeName}
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#hero" className="hover:text-indigo-600 transition-colors">{t.store.nav.home}</a>
            <a href="#products" className="hover:text-indigo-600 transition-colors">{t.store.nav.products}</a>
            <a href="#benefits" className="hover:text-indigo-600 transition-colors">{t.store.nav.why}</a>
            <a href="#faq" className="hover:text-indigo-600 transition-colors">{t.store.nav.faq}</a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <LanguageSwitcher />
            <a 
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noreferrer" 
              aria-label={t.store.whatsappUs}
              className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-indigo-600 bg-indigo-50 px-2.5 sm:px-3.5 py-2 rounded-xl hover:bg-indigo-100 transition-all border border-indigo-100"
            >
              <Phone size={16} />
              <span className="hidden sm:inline">{t.store.whatsappUs}</span>
            </a>
            
            <button 
              onClick={onGoToAdmin}
              aria-label="Admin"
              className="text-xs text-slate-400 hover:text-indigo-600 bg-slate-100 hover:bg-indigo-50 px-2.5 sm:px-3 py-2 rounded-lg font-mono transition-all"
            >
              <span className="hidden sm:inline">Admin </span>⚙️
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="hero" className="relative overflow-hidden bg-white pt-8 pb-16 sm:pb-24 lg:pt-16 lg:pb-32 border-b border-slate-100">
        <div className="absolute inset-0 bg-[radial-gradient(#4f46e5_0.5px,transparent_0.5px)] [background-size:16px_16px] opacity-10"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="lg:grid lg:grid-cols-12 lg:gap-8 items-center">
            
            {/* Hero Text */}
            <div className="text-center lg:text-start lg:col-span-7 space-y-6">
              <motion.div 
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-50 border border-indigo-100 rounded-full text-indigo-700 text-xs sm:text-sm font-semibold"
              >
                <Sparkles size={14} className="text-indigo-600" />
                <span>{t.store.hero.tag}</span>
              </motion.div>

              <motion.h1 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.1 }}
                className="text-3xl sm:text-4xl lg:text-5xl font-sans font-extrabold tracking-tight text-slate-900 leading-tight"
              >
                {t.store.hero.titleBefore} <br className="hidden sm:inline"/>
                <span className="text-indigo-600 relative inline-block">
                  {t.store.hero.titleHighlight}
                  <span className="absolute left-0 right-0 bottom-1 sm:bottom-2 h-1.5 sm:h-2 bg-indigo-100 -z-10 rounded"></span>
                </span> {t.store.hero.titleAfter}
              </motion.h1>

              <motion.p 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
                className="max-w-xl mx-auto lg:mx-0 text-base sm:text-lg text-slate-600 leading-relaxed font-normal"
              >
                {t.store.hero.text}
              </motion.p>

              {/* CTAs */}
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.3 }}
                className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2"
              >
                <a 
                  href="#products"
                  className="w-full sm:w-auto text-center font-sans font-bold text-white bg-indigo-600 px-8 py-4 rounded-2xl shadow-lg shadow-indigo-600/10 hover:bg-indigo-700 hover:shadow-xl transition-all hover:-translate-y-0.5"
                >
                  {t.store.hero.shopNow}
                </a>
                <a 
                  href="#benefits"
                  className="w-full sm:w-auto text-center font-sans font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-8 py-4 rounded-2xl transition-all"
                >
                  {t.store.hero.learnMore}
                </a>
              </motion.div>

              {/* Core Badges */}
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.4 }}
                className="grid grid-cols-3 gap-2 sm:gap-4 max-w-lg mx-auto lg:mx-0 pt-6 border-t border-slate-100 text-center"
              >
                <div className="flex flex-col items-center p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="p-1.5 sm:p-2 bg-indigo-50 rounded-full text-indigo-600 mb-1.5 sm:mb-2">
                    <Truck size={18} />
                  </div>
                  <span className="text-xs font-bold text-slate-900">{t.store.hero.badgeDelivery}</span>
                </div>
                <div className="flex flex-col items-center p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="p-1.5 sm:p-2 bg-indigo-50 rounded-full text-indigo-600 mb-1.5 sm:mb-2">
                    <Check size={18} />
                  </div>
                  <span className="text-xs font-bold text-slate-900">{t.store.hero.badgeCod}</span>
                </div>
                <div className="flex flex-col items-center p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="p-1.5 sm:p-2 bg-indigo-50 rounded-full text-indigo-600 mb-1.5 sm:mb-2">
                    <Shield size={18} />
                  </div>
                  <span className="text-xs font-bold text-slate-900">{t.store.hero.badgeWarranty}</span>
                </div>
              </motion.div>
            </div>

            {/* Hero Image / Dynamic Showcase */}
            <div className="mt-12 lg:mt-0 lg:col-span-5 relative flex justify-center">
              <div className="absolute w-72 h-72 sm:w-80 sm:h-80 bg-indigo-50 rounded-full blur-3xl opacity-60 -top-6 -right-6 animate-pulse"></div>
              <div className="absolute w-72 h-72 sm:w-80 sm:h-80 bg-slate-100 rounded-full blur-3xl opacity-60 -bottom-6 -left-6"></div>
              
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.6 }}
                className="relative bg-white p-4 sm:p-6 rounded-3xl shadow-xl border border-slate-100 max-w-sm sm:max-w-md"
              >
                <img 
                  src="https://images.unsplash.com/photo-1535157412991-2ef801c1748b?auto=format&fit=crop&q=80&w=600" 
                  alt={t.store.hero.imageAlt} 
                  className="rounded-2xl object-cover aspect-[4/3] w-full"
                  referrerPolicy="no-referrer"
                />
                
                {/* Floating Card */}
                <div className="absolute -bottom-6 -right-4 bg-white p-4 rounded-2xl shadow-xl border border-slate-100 flex items-center gap-3 animate-bounce" style={{ animationDuration: '6s' }}>
                  <div className="p-2 bg-slate-950 rounded-xl text-white">
                    <Truck size={18} className="animate-pulse" />
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-bold font-mono">{t.store.hero.fastLabel}</div>
                    <div className="text-xs font-extrabold text-slate-800">{t.store.hero.fastText}</div>
                  </div>
                </div>
              </motion.div>
            </div>

          </div>
        </div>
      </section>

      {/* Trust Badges Bar */}
      <section id="benefits" className="py-12 bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex items-start gap-4 p-4 rounded-2xl hover:bg-slate-50 transition-colors">
              <div className="p-3 bg-indigo-50 rounded-2xl text-indigo-600 shrink-0">
                <Truck size={24} />
              </div>
              <div className="space-y-1 text-start">
                <h3 className="text-base font-bold text-slate-900">{t.store.benefits.delivery.title}</h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  {t.store.benefits.delivery.text}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl hover:bg-slate-50 transition-colors">
              <div className="p-3 bg-indigo-50 rounded-2xl text-indigo-600 shrink-0">
                <Shield size={24} />
              </div>
              <div className="space-y-1 text-start">
                <h3 className="text-base font-bold text-slate-900">{t.store.benefits.quality.title}</h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  {t.store.benefits.quality.text}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl hover:bg-slate-50 transition-colors">
              <div className="p-3 bg-indigo-50 rounded-2xl text-indigo-600 shrink-0">
                <Phone size={24} />
              </div>
              <div className="space-y-1 text-start">
                <h3 className="text-base font-bold text-slate-900">{t.store.benefits.support.title}</h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  {t.store.benefits.support.text}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Showcase / Products Grid */}
      <section id="products" className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Title & Info */}
        <div className="text-center space-y-3 mb-10">
          <h2 className="text-2xl sm:text-3xl font-sans font-black text-slate-900 tracking-tight">
            {t.store.products.title}
          </h2>
          <p className="text-sm sm:text-base text-slate-500 max-w-xl mx-auto">
            {t.store.products.text}
          </p>
          
          {/* Categories Tab Navigation */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
            {CATEGORY_IDS.map(id => (
              <button
                key={id}
                onClick={() => setSelectedCategory(id)}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  selectedCategory === id
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10'
                    : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                {categoryName(id)}
              </button>
            ))}
          </div>
        </div>

        {/* Products Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 sm:gap-8">
          {filteredProducts.map(product => {
            const hasDiscount = product.comparePrice && product.comparePrice > product.price;
            const discountPercent = hasDiscount 
              ? Math.round(((product.comparePrice! - product.price) / product.comparePrice!) * 100) 
              : 0;

            return (
              <motion.div 
                layout
                key={product.id}
                className="bg-white rounded-2xl overflow-hidden border border-slate-100 shadow-sm hover:shadow-xl transition-all flex flex-col group relative"
              >
                {/* Discount Badge */}
                {hasDiscount && (
                  <div className="absolute top-3 start-3 z-10 bg-rose-500 text-white text-[11px] font-black px-2.5 py-1 rounded-lg shadow-sm font-mono animate-pulse">
                    {t.store.products.discount(discountPercent)}
                  </div>
                )}

                {/* Stock Badge */}
                {!product.inStock && (
                  <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] z-10 flex items-center justify-center">
                    <div className="bg-slate-900 text-white text-xs font-black px-4 py-2 rounded-xl">
                      {t.store.products.soldOut}
                    </div>
                  </div>
                )}

                {/* Main Product Image */}
                <div className="aspect-[4/3] bg-slate-50 overflow-hidden relative cursor-pointer" onClick={() => setSelectedProduct(product)}>
                  <img 
                    src={product.images[0]} 
                    alt={product.title} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute bottom-3 end-3 bg-black/50 hover:bg-black/70 text-white p-2 rounded-xl backdrop-blur-sm transition-all" title={t.store.products.quickView}>
                    <Eye size={16} />
                  </div>
                </div>

                {/* Product Content */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5 text-start">
                    <span className="text-[10px] uppercase font-black tracking-wider text-indigo-600 font-mono">
                      {categoryName(product.category)}
                    </span>
                    <h3 
                      onClick={() => setSelectedProduct(product)}
                      className="text-sm sm:text-base font-bold text-slate-800 leading-snug hover:text-indigo-600 transition-colors cursor-pointer line-clamp-2"
                    >
                      {product.title}
                    </h3>
                  </div>

                  {/* Pricing and Button */}
                  <div className="space-y-3 pt-3 border-t border-slate-50">
                    <div className="flex items-baseline justify-between">
                      <span dir="ltr" className="text-lg sm:text-xl font-black text-slate-900 font-mono">{formatDzd(product.price)}</span>
                      {hasDiscount && (
                        <span dir="ltr" className="line-through text-slate-400 text-xs sm:text-sm font-mono">{formatDzd(product.comparePrice!)}</span>
                      )}
                    </div>

                    <button
                      onClick={() => handleBuyNow(product)}
                      disabled={!product.inStock || orderingClosed}
                      className={`w-full py-3 px-4 rounded-xl font-sans font-extrabold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 ${
                        product.inStock && !orderingClosed
                          ? 'bg-indigo-600 text-white shadow-indigo-600/10 hover:bg-indigo-700 hover:-translate-y-0.5 active:translate-y-0'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none'
                      }`}
                    >
                      <ShoppingCart size={16} />
                      <span>{t.store.products.orderNow}</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {filteredProducts.length === 0 && (
          <div className="text-center py-12 text-slate-400">
            {t.store.products.empty}
          </div>
        )}
      </section>

      {/* Process & How It Works section */}
      <section className="bg-slate-100 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-12">
          <div className="space-y-3">
            <h2 className="text-2xl sm:text-3xl font-sans font-black text-slate-900">{t.store.how.title}</h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">{t.store.how.text}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 relative">
            {t.store.how.steps.map((step, i, all) => (
              <div key={i} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-3 relative z-10">
                <div className={`w-12 h-12 ${i === all.length - 1 ? 'bg-slate-900' : 'bg-indigo-600'} rounded-full text-white font-mono text-lg font-black flex items-center justify-center mx-auto shadow-md`}>{i + 1}</div>
                <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="py-16 max-w-4xl mx-auto px-4 sm:px-6">
        <div className="text-center space-y-3 mb-12">
          <h2 className="text-2xl sm:text-3xl font-sans font-black text-slate-900">{t.store.faq.title}</h2>
          <p className="text-xs sm:text-sm text-slate-500">{t.store.faq.text}</p>
        </div>

        <div className="space-y-4">
          {t.store.faq.items.map(({ q, a }) => (
            <div key={q} className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-2 text-start">
              <h3 className="text-base font-bold text-slate-900">{q}</h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">{a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Elegant Footer */}
      <footer className="bg-slate-950 text-slate-400 py-12 border-t border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <div className="flex items-center justify-center gap-2">
            <div className="p-2 bg-indigo-600 rounded-xl text-white">
              <ShoppingBag size={20} />
            </div>
            <span className="text-white font-sans text-xl font-black">{config.storeName}</span>
          </div>

          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            {t.store.footer.text}
          </p>

          <div className="flex items-center justify-center gap-6 text-xs font-semibold">
            <a href="#hero" className="hover:text-indigo-400 transition-colors">{t.store.nav.home}</a>
            <span>•</span>
            <a href="#products" className="hover:text-indigo-400 transition-colors">{t.store.footer.products}</a>
            <span>•</span>
            <a href="#benefits" className="hover:text-indigo-400 transition-colors">{t.store.footer.warranty}</a>
          </div>

          <p className="text-[11px] text-slate-600 font-mono pt-4 border-t border-slate-900">
            &copy; {new Date().getFullYear()} {config.storeName}. {t.store.footer.rights}
          </p>
        </div>
      </footer>


      {/* PRODUCT PREVIEW MODAL */}
      <AnimatePresence>
        {selectedProduct && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-3xl overflow-hidden max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-100 flex flex-col md:flex-row text-start"
            >
              {/* Image side */}
              <div className="md:w-1/2 bg-slate-50 p-4 flex flex-col justify-center relative">
                <button 
                  onClick={() => setSelectedProduct(null)}
                  aria-label={t.store.products.close}
                  className="absolute top-4 end-4 z-10 p-2 bg-white/80 hover:bg-white rounded-full text-slate-600 shadow-sm md:hidden"
                >
                  <X size={18} />
                </button>
                <img 
                  src={selectedProduct.images[0]} 
                  alt={selectedProduct.title} 
                  className="rounded-2xl w-full h-auto object-cover aspect-[4/3] md:aspect-square"
                  referrerPolicy="no-referrer"
                />
                
                {selectedProduct.images.length > 1 && (
                  <div className="flex gap-2 mt-3 justify-center">
                    {selectedProduct.images.map((img, idx) => (
                      <div key={idx} className="w-12 h-12 bg-white rounded-lg border border-slate-100 overflow-hidden">
                        <img src={img} alt={`preview-${idx}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Details side */}
              <div className="md:w-1/2 p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-xs font-black tracking-wider text-indigo-600 uppercase font-mono">
                      {categoryName(selectedProduct.category)}
                    </span>
                    <button 
                      onClick={() => setSelectedProduct(null)}
                  aria-label={t.store.products.close}
                      className="p-1 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 hidden md:block"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
                    {selectedProduct.title}
                  </h3>

                  <div className="flex items-baseline gap-2 pt-1">
                    <span dir="ltr" className="text-2xl font-black text-slate-900 font-mono">{formatDzd(selectedProduct.price)}</span>
                    {selectedProduct.comparePrice && selectedProduct.comparePrice > selectedProduct.price && (
                      <span dir="ltr" className="text-sm line-through text-slate-400 font-mono">{formatDzd(selectedProduct.comparePrice)}</span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
                    {selectedProduct.description}
                  </p>

                  {/* Bullet features */}
                  {selectedProduct.features && selectedProduct.features.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <h4 className="text-xs font-bold text-slate-800">{t.store.products.features}</h4>
                      <ul className="space-y-1.5 text-xs text-slate-600">
                        {selectedProduct.features.map((feature, i) => (
                          <li key={i} className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full shrink-0"></span>
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                  <button
                    onClick={() => handleBuyNow(selectedProduct)}
                    disabled={!selectedProduct.inStock || orderingClosed}
                    className="flex-1 py-4.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed disabled:hover:translate-y-0 active:translate-y-0 text-white rounded-2xl font-sans font-extrabold text-sm sm:text-base shadow-lg shadow-indigo-600/10 hover:shadow-xl transition-all hover:-translate-y-0.5 flex items-center justify-center gap-2"
                  >
                    <ShoppingCart size={18} />
                    <span>{t.store.products.orderNowDetail}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      {/* FAST CHECKOUT MODAL */}
      <AnimatePresence>
        {showCheckoutModal && cart && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white rounded-3xl overflow-hidden max-w-xl w-full max-h-[95vh] overflow-y-auto shadow-2xl border border-slate-100 flex flex-col text-start"
            >
              <div className="p-5 sm:p-6 bg-indigo-600 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black font-sans">{t.checkout.title}</h3>
                  <p className="text-xs opacity-90">{t.checkout.subtitle}</p>
                </div>
                <button 
                  onClick={() => setShowCheckoutModal(false)}
                  aria-label={t.store.products.close}
                  className="p-1.5 bg-indigo-700/50 hover:bg-indigo-700 text-white rounded-xl transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmitOrder} className="p-6 sm:p-8 space-y-6">
                
                {/* Cart summary */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center gap-4 text-start">
                  <img 
                    src={cart.product.images[0]} 
                    alt={cart.product.title} 
                    className="w-16 h-16 rounded-xl object-cover shrink-0" 
                    referrerPolicy="no-referrer"
                  />
                  <div className="flex-1 space-y-1">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-1">{cart.product.title}</h4>
                    <div className="flex items-center justify-between">
                      <div className="text-xs text-slate-500 font-semibold font-mono">
                        {t.checkout.price} <span dir="ltr">{formatDzd(cart.product.price)}</span>
                      </div>
                      
                      {/* Quantity Selector */}
                      <div className="flex items-center gap-2 bg-white rounded-lg border border-slate-200 p-1">
                        <button 
                          type="button" 
                          onClick={() => cart.quantity > 1 && setCart({ ...cart, quantity: cart.quantity - 1 })}
                          aria-label={t.checkout.decrease}
                          className="w-6 h-6 rounded-md hover:bg-slate-100 flex items-center justify-center font-bold text-xs"
                        >
                          -
                        </button>
                        <span className="text-xs font-bold font-mono px-1">{cart.quantity}</span>
                        <button 
                          type="button" 
                          onClick={() => cart.quantity < MAX_QUANTITY && setCart({ ...cart, quantity: cart.quantity + 1 })}
                          disabled={cart.quantity >= MAX_QUANTITY}
                          aria-label={t.checkout.increase}
                          className="w-6 h-6 rounded-md hover:bg-slate-100 flex items-center justify-center font-bold text-xs"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Validation Error Alert */}
                {formError && (
                  <div role="alert" className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-xs sm:text-sm font-semibold flex items-center gap-2">
                    <AlertCircle size={16} />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Form fields */}
                <div className="space-y-4">
                  {/* Name */}
                  <div className="space-y-1.5">
                    <label htmlFor="co-name" className="text-xs font-bold text-slate-700">{t.checkout.name} <span className="text-rose-500">*</span></label>
                    <input id="co-name" 
                      type="text" 
                      required
                      placeholder={t.checkout.namePlaceholder}
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        setFormError('');
                      }}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10 transition-all outline-none text-xs sm:text-sm"
                    />
                  </div>

                  {/* Phone */}
                  <div className="space-y-1.5">
                    <label htmlFor="co-phone" className="text-xs font-bold text-slate-700">{t.checkout.phone} <span className="text-rose-500">*</span></label>
                    <input id="co-phone" 
                      type="tel" 
                      required
                      placeholder={t.checkout.phonePlaceholder}
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        setFormError('');
                      }}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10 transition-all outline-none text-left font-mono text-xs sm:text-sm"
                      dir="ltr"
                    />
                  </div>

                  {/* Wilaya Selection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="co-wilaya" className="text-xs font-bold text-slate-700">{t.checkout.wilaya} <span className="text-rose-500">*</span></label>
                      <select id="co-wilaya" 
                        value={selectedWilayaCode}
                        onChange={(e) => setSelectedWilayaCode(Number(e.target.value))}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 outline-none text-xs sm:text-sm bg-white"
                      >
                        {wilayas.filter(w => w.available).map(w => (
                          <option key={w.code} value={w.code}>
                            {String(w.code).padStart(2, '0')} - {wilayaName(w)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Commune */}
                    <div className="space-y-1.5">
                      <label htmlFor="co-commune" className="text-xs font-bold text-slate-700">{t.checkout.commune} <span className="text-rose-500">*</span></label>
                      <input id="co-commune" 
                        type="text" 
                        required
                        placeholder={t.checkout.communePlaceholder}
                        value={commune}
                        onChange={(e) => {
                          setCommune(e.target.value);
                          setFormError('');
                        }}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10 transition-all outline-none text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  {/* Shipping Type */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">{t.checkout.shippingMethod}</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setShippingType('home')}
                        aria-pressed={shippingType === 'home'}
                        className={`p-3.5 rounded-xl border text-start transition-all flex flex-col justify-between h-20 ${
                          shippingType === 'home'
                            ? 'border-indigo-600 bg-indigo-50/50 text-indigo-900 ring-2 ring-indigo-600/10'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                        }`}
                      >
                        <span className="text-xs font-extrabold flex items-center gap-1.5">
                          <Truck size={14} />
                          {t.shipping.home}
                        </span>
                        <span dir="ltr" className="text-xs font-black font-mono">+{formatDzd(selectedWilaya?.homePrice ?? 0)}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShippingType('desk')}
                        aria-pressed={shippingType === 'desk'}
                        className={`p-3.5 rounded-xl border text-start transition-all flex flex-col justify-between h-20 ${
                          shippingType === 'desk'
                            ? 'border-indigo-600 bg-indigo-50/50 text-indigo-900 ring-2 ring-indigo-600/10'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                        }`}
                      >
                        <span className="text-xs font-extrabold flex items-center gap-1.5">
                          <MapPin size={14} />
                          {t.shipping.desk}
                        </span>
                        <span dir="ltr" className="text-xs font-black font-mono">+{formatDzd(selectedWilaya?.deskPrice ?? 0)}</span>
                      </button>
                    </div>
                  </div>

                  {/* Notes */}
                  <div className="space-y-1.5">
                    <label htmlFor="co-notes" className="text-xs font-bold text-slate-700">{t.checkout.notes}</label>
                    <textarea id="co-notes" 
                      placeholder={t.checkout.notesPlaceholder}
                      rows={2}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10 transition-all outline-none text-xs sm:text-sm"
                    />
                  </div>
                </div>

                {/* Final calculation details */}
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <div className="flex justify-between text-xs sm:text-sm text-slate-500 font-semibold">
                    <span>{t.checkout.itemsTotal}</span>
                    <span dir="ltr" className="font-mono">{formatDzd(cart.product.price * cart.quantity)}</span>
                  </div>
                  <div className="flex justify-between text-xs sm:text-sm text-slate-500 font-semibold">
                    <span>{t.checkout.deliveryTo(selectedWilaya ? wilayaName(selectedWilaya) : '')}</span>
                    <span dir="ltr" className="font-mono">{formatDzd(shippingFee)}</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-slate-900 border-t border-dashed border-slate-200 pt-2">
                    <span>{t.checkout.estimatedTotal}</span>
                    <span dir="ltr" data-testid="estimated-total" className="font-mono text-indigo-600 text-lg sm:text-xl">{formatDzd(totalAmount)}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-medium">
                    {whatsAppOnly ? t.checkout.estimateWhatsApp : t.checkout.estimateOnline}
                  </p>
                </div>

                {/* Action button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 disabled:cursor-wait text-white rounded-2xl font-sans font-black text-sm sm:text-base shadow-lg shadow-indigo-600/10 hover:shadow-xl transition-all hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2"
                >
                  {whatsAppOnly ? <Phone size={20} /> : <Check size={20} />}
                  <span>{submitting ? t.checkout.submitting : whatsAppOnly ? t.checkout.submitWhatsApp : t.checkout.submit}</span>
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      {/* ORDER SUCCESS MODAL */}
      <AnimatePresence>
        {successOrder && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl overflow-hidden max-w-md w-full shadow-2xl border border-slate-100 p-6 sm:p-8 text-center space-y-6"
            >
              <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                <Check size={32} />
              </div>

              <div className="space-y-2">
                <h3 className="text-xl sm:text-2xl font-sans font-black text-slate-950">{t.success.title}</h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-sm mx-auto">
                  {t.success.thanksBefore}<strong className="text-slate-800">{successOrder.customerName}</strong>{t.success.thanksMiddle}<strong className="text-slate-800">{orderWilaya(successOrder, wilayas)}</strong>{t.success.thanksAfter}
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2.5 text-start font-semibold text-xs sm:text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">{t.success.number}</span>
                  <span dir="ltr" data-testid="order-number" className="font-mono font-bold text-slate-800">{successOrder.number}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="shrink-0 text-slate-400">{t.success.product}</span>
                  <span className="text-slate-800 line-clamp-1">{successOrder.items[0].title}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{t.checkout.itemsTotal}</span>
                  <span dir="ltr" className="font-mono text-slate-800">{formatDzd(successOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{t.success.delivery}</span>
                  <span dir="ltr" className="font-mono text-slate-800">{formatDzd(successOrder.shippingFee)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 border-dashed pt-2.5">
                  <span className="text-slate-800 font-extrabold">{t.success.total}</span>
                  <span dir="ltr" data-testid="order-total" className="font-mono font-black text-indigo-600 text-base">{formatDzd(successOrder.totalAmount)}</span>
                </div>
              </div>

              {/* Algerian WhatsApp Prompt - Extremely standard */}
              <div className="space-y-3 pt-2">
                {config.allowWhatsAppOrder && (<>
                <p className="text-xs text-indigo-600 font-bold">
                  {t.success.whatsappHint}
                </p>
                <button
                  onClick={() => handleSendWhatsApp(successOrder)}
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-sans font-bold text-sm sm:text-base transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <Phone size={18} />
                  <span>{t.success.whatsappButton}</span>
                </button>
                </>)}
                
                <button
                  onClick={() => setSuccessOrder(null)}
                  className="w-full py-2 text-xs font-semibold text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {t.success.back}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
