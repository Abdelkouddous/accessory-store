export interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  comparePrice?: number;
  category: string;
  images: string[];
  inStock: boolean;
  features: string[];
}

export interface OrderItem {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  image?: string;
}

export interface Order {
  id: string;
  customerName: string;
  customerPhone: string;
  wilaya: string;
  commune: string;
  shippingType: 'home' | 'desk';
  shippingFee: number;
  items: OrderItem[];
  totalAmount: number;
  status: 'pending' | 'shipped' | 'completed' | 'cancelled';
  createdAt: string;
  notes?: string;
}

export interface ShopConfig {
  storeName: string;
  whatsappNumber: string;
  currency: string;
  allowWhatsAppOrder: boolean;
  allowDashboardOrder: boolean;
  pinCode: string;
}

export interface WilayaShipping {
  code: number;
  nameAr: string;
  nameFr: string;
  homePrice: number;
  deskPrice: number;
  available: boolean;
}
