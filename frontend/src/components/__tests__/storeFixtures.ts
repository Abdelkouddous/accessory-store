import type { ApiOrder, ApiProduct, ApiShop, ApiWilaya } from '../../api/types';

export const product: ApiProduct = {
  id: '5f0c6c1e-8a51-4c51-9a2e-2b7d7f0f8a11', slug: 'prod-1', title: 'حقيبة هاتف جلدية',
  description: 'حافظة', price: 2400, comparePrice: 3500, category: 'cases',
  images: ['https://example.com/a.jpg'], features: [], inStock: true,
};
export const soldOut: ApiProduct = { ...product, id: 'aaaaaaaa-0000-4000-8000-000000000002', slug: 'prod-2', title: 'شاحن', inStock: false };

export const wilayas: ApiWilaya[] = [
  { code: 16, nameAr: 'الجزائر العاصمة', nameFr: 'Alger', homePrice: 350, deskPrice: 200, available: true },
  { code: 31, nameAr: 'وهران', nameFr: 'Oran', homePrice: 500, deskPrice: 350, available: true },
];

export const shop = (over: Partial<ApiShop> = {}): ApiShop => ({
  storeName: 'الفخامة', whatsappNumber: '+213550123456', currency: 'دج',
  allowWhatsAppOrder: true, allowDashboardOrder: true, ...over,
});

export const serverOrder = (over: Partial<ApiOrder> = {}): ApiOrder => ({
  id: '0c9d8e7f-1111-4222-8333-944455556666', number: 'ORD-261221-EYHVS',
  customerName: 'Yacine', customerPhone: '0550123456', wilayaCode: 16, wilayaName: '16 - الجزائر العاصمة',
  commune: 'Alger', shippingType: 'home', shippingFee: 350, subtotal: 2400, totalAmount: 2750,
  status: 'pending', items: [{ productId: product.id, title: product.title, unitPrice: 2400, quantity: 1, lineTotal: 2400 }],
  createdAt: '2026-12-21T10:00:00Z', updatedAt: '2026-12-21T10:00:00Z', ...over,
});
