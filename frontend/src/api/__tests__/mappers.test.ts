import { describe, expect, it } from 'vitest';
import { fromOrderForm, fromProductForm, toOrder, toProduct, toShop, toStats, toWilaya } from '../mappers';
import { orderOut, productOut, shopOut, wilayaOut } from './fixtures';

describe('mappers: API → UI', () => {
  it('maps a product and keeps the API id (UUID) and slug', () => {
    expect(toProduct(productOut)).toEqual({
      id: productOut.id, slug: 'prod-1', title: productOut.title, description: 'حافظة هاتف راقية',
      price: 2400, comparePrice: 3500, category: 'cases', images: productOut.images,
      features: productOut.features, inStock: true,
    });
  });

  it('turns null into undefined (no compare price, no notes, deleted product, no image)', () => {
    expect(toProduct({ ...productOut, compare_price: null }).comparePrice).toBeUndefined();
    const order = toOrder(orderOut);
    expect(order.notes).toBeUndefined();
    expect(order.items[0].image).toBeUndefined();
    expect(order.items[1].productId).toBeUndefined();
  });

  it('maps an order with the server amounts and wilaya name', () => {
    const o = toOrder(orderOut);
    expect(o).toMatchObject({
      number: 'ORD-261221-EYHVS', wilayaCode: 16, wilayaName: '16 - الجزائر العاصمة',
      shippingType: 'home', shippingFee: 350, subtotal: 2400, totalAmount: 2750, status: 'pending',
    });
    expect(o.items.map((i) => [i.unitPrice, i.quantity, i.lineTotal])).toEqual([[2400, 1, 2400], [800, 2, 1600]]);
  });

  it('maps wilayas and shop settings', () => {
    expect(toWilaya(wilayaOut)).toEqual({ code: 16, nameAr: 'الجزائر العاصمة', nameFr: 'Alger', homePrice: 350, deskPrice: 200, available: true });
    expect(toShop(shopOut)).toEqual({
      storeName: 'الفخامة لإكسسوارات الهواتف', whatsappNumber: '+213550123456', currency: 'دج',
      allowWhatsAppOrder: true, allowDashboardOrder: false,
    });
  });

  it('fills missing statuses with 0 in stats', () => {
    const s = toStats({
      orders_by_status: { pending: 2 } as never, orders_today: 1, revenue_completed: 0,
      revenue_pending_cod: 5500, products_total: 4, products_out_of_stock: 1,
    });
    expect(s.ordersByStatus).toEqual({ pending: 2, shipped: 0, completed: 0, cancelled: 0 });
    expect(s.revenuePendingCod).toBe(5500);
  });
});

describe('mappers: UI → API', () => {
  it('sends ids and quantities only, never prices or totals', () => {
    const body = fromOrderForm({
      customerName: 'Yacine', customerPhone: '0550 12 34 56', wilayaCode: 16, commune: 'Alger',
      shippingType: 'desk', items: [{ productId: 'prod-1', quantity: 2 }], notes: '  ',
    });
    expect(body).toEqual({
      customer_name: 'Yacine', customer_phone: '0550 12 34 56', wilaya_code: 16, commune: 'Alger',
      shipping_type: 'desk', items: [{ product_id: 'prod-1', quantity: 2 }], notes: null,
    });
    expect(JSON.stringify(body)).not.toMatch(/price|total|fee/);
  });

  it('maps a product form, sending null for an empty compare price', () => {
    expect(fromProductForm({
      slug: 'glass', title: 'Glass', description: '', price: 800, category: 'protection',
      images: [], features: [], inStock: true,
    })).toMatchObject({ slug: 'glass', compare_price: null, in_stock: true });
    const base = { slug: 'g', title: 'G', description: '', price: 800, category: 'c', images: [], features: [], inStock: true };
    expect(fromProductForm({ ...base, comparePrice: 0 }).compare_price).toBeNull();
    expect(fromProductForm({ ...base, comparePrice: 1200 }).compare_price).toBe(1200);
  });
});
