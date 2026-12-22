// Response shapes as the API returns them (see docs/openapi.json and backend seed data).
import type { components } from '../schema';
type S = components['schemas'];

export const productOut: S['ProductOut'] = {
  id: '5f0c6c1e-8a51-4c51-9a2e-2b7d7f0f8a11',
  slug: 'prod-1',
  title: 'حقيبة هاتف جلدية فاخرة مع حماية الكاميرا (iPhone/Samsung)',
  description: 'حافظة هاتف راقية',
  price: 2400,
  compare_price: 3500,
  category: 'cases',
  images: ['https://images.unsplash.com/photo-1603302576837-37561b2e2302'],
  features: ['جلد طبيعي فاخر مضاد للبصمات'],
  in_stock: true,
  created_at: '2026-12-21T09:00:00Z',
  updated_at: '2026-12-21T09:00:00Z',
};

export const wilayaOut: S['WilayaOut'] = {
  code: 16, name_ar: 'الجزائر العاصمة', name_fr: 'Alger', home_price: 350, desk_price: 200, available: true,
};

export const shopOut: S['ShopSettingsOut'] = {
  store_name: 'الفخامة لإكسسوارات الهواتف',
  whatsapp_number: '+213550123456',
  currency: 'دج',
  allow_whatsapp_order: true,
  allow_dashboard_order: false,
};

export const orderOut: S['OrderOut'] = {
  id: '0c9d8e7f-1111-4222-8333-944455556666',
  number: 'ORD-261221-EYHVS',
  customer_name: 'Yacine Benmeradi',
  customer_phone: '0550123456',
  wilaya_code: 16,
  wilaya_name: '16 - الجزائر العاصمة',
  commune: "Sidi M'Hamed",
  shipping_type: 'home',
  shipping_fee: 350,
  subtotal: 2400,
  total_amount: 2750,
  status: 'pending',
  notes: null,
  items: [
    { product_id: productOut.id, title: productOut.title, unit_price: 2400, quantity: 1, line_total: 2400, image: null },
    { product_id: null, title: 'منتج محذوف', unit_price: 800, quantity: 2, line_total: 1600, image: 'https://example.com/x.jpg' },
  ],
  created_at: '2026-12-21T09:30:00Z',
  updated_at: '2026-12-21T09:30:00Z',
};
