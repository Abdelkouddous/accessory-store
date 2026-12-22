// The only place where API snake_case meets UI camelCase. Pure functions, unit-tested.
import type { components } from './schema';
import type {
  ApiOrder, ApiOrderItem, ApiProduct, ApiShop, ApiStats, ApiWilaya, OrderForm, ProductForm,
} from './types';

type S = components['schemas'];

const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function toProduct(p: S['ProductOut']): ApiProduct {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    price: p.price,
    comparePrice: opt(p.compare_price),
    category: p.category,
    images: p.images,
    features: p.features,
    inStock: p.in_stock,
  };
}

export function toWilaya(w: S['WilayaOut']): ApiWilaya {
  return {
    code: w.code,
    nameAr: w.name_ar,
    nameFr: w.name_fr,
    homePrice: w.home_price,
    deskPrice: w.desk_price,
    available: w.available,
  };
}

export function toShop(s: S['ShopSettingsOut']): ApiShop {
  return {
    storeName: s.store_name,
    whatsappNumber: s.whatsapp_number,
    currency: s.currency,
    allowWhatsAppOrder: s.allow_whatsapp_order,
    allowDashboardOrder: s.allow_dashboard_order,
  };
}

export function toOrderItem(i: S['OrderItemOut']): ApiOrderItem {
  return {
    productId: opt(i.product_id),
    title: i.title,
    unitPrice: i.unit_price,
    quantity: i.quantity,
    lineTotal: i.line_total,
    image: opt(i.image),
  };
}

export function toOrder(o: S['OrderOut']): ApiOrder {
  return {
    id: o.id,
    number: o.number,
    customerName: o.customer_name,
    customerPhone: o.customer_phone,
    wilayaCode: o.wilaya_code,
    wilayaName: o.wilaya_name,
    commune: o.commune,
    shippingType: o.shipping_type,
    shippingFee: o.shipping_fee,
    subtotal: o.subtotal,
    totalAmount: o.total_amount,
    status: o.status,
    notes: opt(o.notes),
    items: o.items.map(toOrderItem),
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

export function toStats(s: S['DashboardStats']): ApiStats {
  const by = s.orders_by_status as Partial<Record<keyof ApiStats['ordersByStatus'], number>>;
  return {
    ordersByStatus: {
      pending: by.pending ?? 0,
      shipped: by.shipped ?? 0,
      completed: by.completed ?? 0,
      cancelled: by.cancelled ?? 0,
    },
    ordersToday: s.orders_today,
    revenueCompleted: s.revenue_completed,
    revenuePendingCod: s.revenue_pending_cod,
    productsTotal: s.products_total,
    productsOutOfStock: s.products_out_of_stock,
  };
}

/** Checkout form → request body. Sends ids and quantities only: never prices or totals. */
export function fromOrderForm(f: OrderForm): S['OrderCreate'] {
  return {
    customer_name: f.customerName,
    customer_phone: f.customerPhone,
    wilaya_code: f.wilayaCode,
    commune: f.commune,
    shipping_type: f.shippingType,
    items: f.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
    notes: f.notes?.trim() ? f.notes.trim() : null,
  };
}

export function fromProductForm(f: ProductForm): S['ProductCreate'] {
  return {
    slug: f.slug,
    title: f.title,
    description: f.description,
    price: f.price,
    compare_price: f.comparePrice ? f.comparePrice : null, // empty or 0 = no old price
    category: f.category,
    images: f.images,
    features: f.features,
    in_stock: f.inStock,
  };
}
