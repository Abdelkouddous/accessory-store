// The demo is driven through the real API client, so paths, types and Arabic errors are checked too.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import * as api from '../../api/endpoints';
import { MESSAGES } from '../../api/errors';
import { configureHttp } from '../../api/http';
import { createDemoFetch } from '../demoFetch';
import { setLang } from '../../i18n';
import { DEMO_ADMIN, resetState } from '../state';
import { SAMPLE } from '../translations';

let token: string | null = null;
const signIn = async () => { token = (await api.login(DEMO_ADMIN.email, DEMO_ADMIN.password)).access_token; };
const form = (over = {}) => ({
  customerName: 'Test Customer', customerPhone: '+213 550 12 34 56', wilayaCode: 31, commune: 'Bir El Djir',
  shippingType: 'desk' as const, items: [{ productId: 'prod-1', quantity: 2 }], ...over,
});

beforeEach(() => {
  resetState();
  token = null;
  configureHttp({ baseUrl: 'https://demo.invalid/api/v1', fetch: createDemoFetch(0), getToken: () => token });
});

test.each(['products', 'wilayas'])('demo %s are the same as the backend seed', (name) => {
  const read = (p: string) => JSON.parse(readFileSync(resolve(process.cwd(), p), 'utf8'));
  expect(read(`src/demo/${name}.json`)).toEqual(read(`../backend/app/seed_data/${name}.json`));
});

test('the store loads: shop, products and all 69 wilayas', async () => {
  expect((await api.getShop()).allowDashboardOrder).toBe(true);
  expect((await api.listProducts({ limit: 100 })).items[0].slug).toBe('prod-1');
  expect(await api.listWilayas()).toHaveLength(69);
});

test('an order is priced from the catalog, stored, and shipped by the admin', async () => {
  const [product] = (await api.listProducts()).items;
  const wilaya = (await api.listWilayas()).find((w) => w.code === 31)!;
  const order = await api.placeOrder(form());
  expect(order).toMatchObject({
    status: 'pending', customerPhone: '0550123456', subtotal: product.price * 2,
    shippingFee: wilaya.deskPrice, totalAmount: product.price * 2 + wilaya.deskPrice,
  });
  expect(order.number).toMatch(/^ORD-\d{6}-[2-9A-HJKMNP-Z]{5}$/);

  await signIn();
  const before = await api.getStats();
  await expect(api.setOrderStatus(order.id, 'completed')).rejects.toMatchObject({ status: 409, message: MESSAGES.badStatus });
  await api.setOrderStatus(order.id, 'shipped');
  await api.setOrderStatus(order.id, 'completed');
  const found = await api.listOrders({ q: order.number });
  expect(found.total).toBe(1);
  expect(found.items[0].status).toBe('completed');
  expect((await api.getStats()).revenueCompleted).toBe(before.revenueCompleted + order.totalAmount);
});

test('a price sent by the client is ignored', async () => {
  const body = { customer_name: 'Test', customer_phone: '0550123456', wilaya_code: 16, commune: 'Alger',
    items: [{ product_id: 'prod-1', quantity: 1, unit_price: 1 }], total_amount: 1 };
  const res = await createDemoFetch(0)('https://demo.invalid/api/v1/orders', { method: 'POST', body: JSON.stringify(body) });
  const [product] = (await api.listProducts()).items;
  expect((await res.json()).subtotal).toBe(product.price);
});

test.each([
  ['bad phone', { customerPhone: '12345' }, 422, 'customer_phone'],
  ['unknown product', { items: [{ productId: 'nope', quantity: 1 }] }, 422, 'items'],
  ['21 of one product', { items: [{ productId: 'prod-1', quantity: 21 }] }, 422, 'quantity'],
  ['too many units', { items: [{ productId: 'prod-1', quantity: 15 }, { productId: 'prod-1', quantity: 15 }] }, 422, 'items'],
])('order refused: %s', async (_name, over, status, field) => {
  await expect(api.placeOrder(form(over))).rejects.toMatchObject({ status, field });
});

test('admin changes reach the store: closed wilaya, sold-out product, ordering turned off', async () => {
  await signIn();
  await api.updateWilaya(31, { available: false });
  expect(await api.listWilayas()).toHaveLength(68);
  await expect(api.placeOrder(form())).rejects.toMatchObject({ status: 422, field: 'wilaya_code' });
  const [product] = (await api.listProducts()).items;
  await api.updateProduct(product.id, { inStock: false });
  await expect(api.placeOrder(form({ wilayaCode: 16 }))).rejects.toMatchObject({ status: 409 });
  await api.updateShop({ allowDashboardOrder: false });
  await expect(api.placeOrder(form({ wilayaCode: 16 }))).rejects.toMatchObject({ status: 403 });
});

test('products: create, duplicate slug, rejected edit changes nothing, delete keeps old orders', async () => {
  await signIn();
  const input = { slug: 'new-case', title: 'New case', description: '', price: 1000, category: 'cases', images: [], features: [], inStock: true };
  const created = await api.createProduct(input);
  await expect(api.createProduct(input)).rejects.toMatchObject({ status: 409, field: 'slug' });
  await expect(api.updateProduct(created.id, { title: 'Changed', comparePrice: 500 })).rejects.toMatchObject({ status: 422, field: 'compare_price' });
  expect((await api.listProducts()).items[0].title).toBe('New case');
  const order = await api.placeOrder(form({ items: [{ productId: created.id, quantity: 1 }] }));
  await api.deleteProduct(created.id);
  expect((await api.listOrders({ q: order.number })).items[0].items[0].title).toBe('New case');
});

test('admin calls need the demo login', async () => {
  await expect(api.login(DEMO_ADMIN.email, 'wrong')).rejects.toMatchObject({ status: 401, message: MESSAGES.loginFailed });
  await expect(api.listOrders()).rejects.toMatchObject({ status: 401 });
  await expect(api.getStats()).rejects.toMatchObject({ status: 401 });
});

test('reset brings the sample data back', async () => {
  await signIn();
  const { total } = await api.listOrders();
  await api.placeOrder(form());
  expect((await api.listOrders()).total).toBe(total + 1);
  resetState();
  expect((await api.listOrders()).total).toBe(total);
});

describe.each(['en', 'fr'] as const)('sample content in %s', (lang) => {
  beforeEach(() => setLang(lang));
  afterEach(() => { setLang('ar'); localStorage.removeItem('lang'); });
  const arabic = /\p{Script=Arabic}/u;

  test('every sample text is translated in what the visitor sees', async () => {
    await signIn();
    expect(JSON.stringify(await api.getShop()).replace('دج', '')).not.toMatch(arabic);
    expect(JSON.stringify(await api.listProducts({ limit: 100 }))).not.toMatch(arabic);
    const orders = (await api.listOrders()).items.map(({ wilayaName: _, ...o }) => o); // the UI looks the wilaya up by code
    expect(orders).toHaveLength(4);
    expect(JSON.stringify(orders)).not.toMatch(arabic);
    for (const [slug, p] of Object.entries(SAMPLE[lang].products)) {
      expect([slug, p.features.length]).toEqual([slug, 4]);
    }
  });

  test('search works on the translated names, and saved data stays in Arabic', async () => {
    await signIn();
    expect((await api.listOrders({ q: 'benmeradi' })).total).toBe(1);
    const [product] = (await api.listProducts({ limit: 100 })).items;
    await api.updateProduct(product.id, { price: 2500 });
    setLang('ar');
    expect((await api.listProducts({ limit: 100 })).items[0]).toMatchObject({ price: 2500, title: expect.stringMatching(arabic) });
  });
});
