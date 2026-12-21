// UI-side (camelCase) types for data coming from the API. Mapped from the generated
// `schema.d.ts` in `mappers.ts`; that file is the only place snake_case meets camelCase.

export type OrderStatus = 'pending' | 'shipped' | 'completed' | 'cancelled';
export type ShippingType = 'home' | 'desk';

export interface ApiProduct {
  id: string;
  slug: string;
  title: string;
  description: string;
  price: number;
  comparePrice?: number;
  category: string;
  images: string[];
  features: string[];
  inStock: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiWilaya {
  code: number;
  nameAr: string;
  nameFr: string;
  homePrice: number;
  deskPrice: number;
  available: boolean;
}

export interface ApiShop {
  storeName: string;
  whatsappNumber: string;
  currency: string;
  allowWhatsAppOrder: boolean;
  allowDashboardOrder: boolean;
}

export interface ApiOrderItem {
  productId?: string;
  title: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  image?: string;
}

export interface ApiOrder {
  id: string;
  number: string;
  customerName: string;
  customerPhone: string;
  wilayaCode: number;
  wilayaName: string;
  commune: string;
  shippingType: ShippingType;
  shippingFee: number;
  subtotal: number;
  totalAmount: number;
  status: OrderStatus;
  notes?: string;
  items: ApiOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ApiStats {
  ordersByStatus: Record<OrderStatus, number>;
  ordersToday: number;
  revenueCompleted: number;
  revenuePendingCod: number;
  productsTotal: number;
  productsOutOfStock: number;
}

/** What the checkout form collects. Prices are NOT part of it: the server computes them. */
export interface OrderForm {
  customerName: string;
  customerPhone: string;
  wilayaCode: number;
  commune: string;
  shippingType: ShippingType;
  items: { productId: string; quantity: number }[];
  notes?: string;
}

/** What the admin product form edits. */
export interface ProductForm {
  slug: string;
  title: string;
  description: string;
  price: number;
  comparePrice?: number;
  category: string;
  images: string[];
  features: string[];
  inStock: boolean;
}
