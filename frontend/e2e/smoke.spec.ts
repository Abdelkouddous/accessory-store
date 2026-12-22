import { expect, request, test } from '@playwright/test';

// Smoke test for the cash-on-delivery flow on a real stack (Postgres + API + storefront).
// It places a real order and then cancels it, so it only runs against localhost unless E2E_ALLOW_REMOTE=1.
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:3000';
const API = (process.env.E2E_API_URL ?? 'http://localhost:8000').replace(/\/$/, '') + '/api/v1';
const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'admin@example.com',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'change-me-please', // .env.example demo values
};
const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(url);

test.beforeAll(() => {
  if (process.env.E2E_ALLOW_REMOTE !== '1' && !(isLocal(WEB) && isLocal(API))) {
    throw new Error(`Refusing to place a real order on ${WEB} / ${API}. Set E2E_ALLOW_REMOTE=1 to override.`);
  }
});

test('a customer places a COD order and it is stored with server prices', async ({ page }) => {
  const api = await request.newContext();
  const wilaya = (await (await api.get(`${API}/shipping/wilayas`)).json()).find((w: { code: number }) => w.code === 31);
  const product = (await (await api.get(`${API}/products`, { params: { in_stock: true, limit: 1 } })).json()).items[0];
  expect(wilaya, 'seeded wilaya 31').toBeTruthy();
  expect(product, 'an in-stock product').toBeTruthy();

  await page.goto('/');
  // Click "order now" on the card of exactly the product we priced, not just the first card.
  const card = page.locator('div').filter({ has: page.getByText(product.title, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: /اطلب الآن/ }) }).last();
  await card.getByRole('button', { name: /اطلب الآن/ }).click();

  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'تأكيد إرسال الطلب' }) });
  const phone = `07${String(Date.now()).slice(-8)}`; // unique per run, valid Algerian mobile
  await form.getByLabel(/الاسم الكامل/).fill('E2E Smoke Test');
  await form.getByLabel(/رقم الهاتف/).fill(phone);
  await form.getByLabel(/الولاية/).selectOption('31');
  await form.getByLabel(/البلدية/).fill('Bir El Djir');
  await form.getByRole('button', { name: /مكتب الاستلام/ }).click(); // desk delivery
  await form.getByRole('button', { name: 'تأكيد إرسال الطلب' }).click();

  const number = (await page.getByTestId('order-number').textContent())!.trim();
  expect(number).toMatch(/^ORD-\d{6}-[2-9A-HJKMNP-Z]{5}$/);
  const expectedTotal = product.price + wilaya.desk_price;
  const nbsp = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  await expect(page.getByTestId('order-total')).toHaveText(`${nbsp(expectedTotal)}\u00A0دج`);

  // The order exists on the server with server-side prices.
  const token = (await (await api.post(`${API}/auth/login`, { data: ADMIN })).json()).access_token;
  const auth = { Authorization: `Bearer ${token}` };
  const orders = await (await api.get(`${API}/admin/orders`, { params: { q: number }, headers: auth })).json();
  expect(orders.total).toBe(1);
  expect(orders.items[0]).toMatchObject({
    number, status: 'pending', customer_phone: phone, wilaya_code: 31, shipping_type: 'desk',
    subtotal: product.price, shipping_fee: wilaya.desk_price, total_amount: expectedTotal,
  });

  // Clean up: cancel the test order so it doesn't count as cash to collect.
  const cancelled = await api.patch(`${API}/admin/orders/${orders.items[0].id}/status`, { data: { status: 'cancelled' }, headers: auth });
  expect(cancelled.ok()).toBe(true);
  await api.dispose();
});
