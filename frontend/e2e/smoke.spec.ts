import { expect, request, test } from '@playwright/test';

// Smoke test for the cash-on-delivery flow on a real stack (Postgres + API + storefront).
// It places a real order, so run it against a local or throwaway database only.
const API = (process.env.E2E_API_URL ?? 'http://localhost:8000').replace(/\/$/, '') + '/api/v1';
const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'admin@example.com',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'change-me-please',
};

test('a customer places a COD order and it is stored with server prices', async ({ page }) => {
  const api = await request.newContext();
  const wilaya = (await (await api.get(`${API}/shipping/wilayas`)).json()).find((w: { code: number }) => w.code === 31);
  const product = (await (await api.get(`${API}/products`, { params: { in_stock: true, limit: 1 } })).json()).items[0];
  expect(wilaya, 'seeded wilaya 31').toBeTruthy();

  await page.goto('/');
  await page.getByText(product.title).first().waitFor();
  await page.getByRole('button', { name: /اطلب الآن/ }).first().click();

  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'تأكيد إرسال الطلب' }) });
  const fields = form.getByRole('textbox');
  const phone = `07${String(Date.now()).slice(-8)}`; // unique per run, valid Algerian mobile
  await fields.nth(0).fill('E2E Smoke Test');
  await fields.nth(1).fill(phone);
  await form.locator('select').first().selectOption('31');
  await fields.nth(2).fill('Bir El Djir');
  await form.getByRole('button', { name: /مكتب الاستلام/ }).click(); // desk delivery

  await form.getByRole('button', { name: 'تأكيد إرسال الطلب' }).click();

  const number = (await page.getByTestId('order-number').textContent())!.trim();
  expect(number).toMatch(/^ORD-\d{6}-[2-9A-HJKMNP-Z]{5}$/);
  const expectedTotal = product.price + wilaya.desk_price;
  await expect(page.getByTestId('order-total')).toHaveText(`${expectedTotal.toLocaleString('fr-FR').replace(/\s/g, '\u00A0')}\u00A0دج`);

  // The order exists on the server with server-side prices.
  const token = (await (await api.post(`${API}/auth/login`, { data: ADMIN })).json()).access_token;
  const orders = await (await api.get(`${API}/admin/orders`, { params: { q: number }, headers: { Authorization: `Bearer ${token}` } })).json();
  expect(orders.total).toBe(1);
  expect(orders.items[0]).toMatchObject({
    number, status: 'pending', customer_phone: phone, wilaya_code: 31, shipping_type: 'desk',
    subtotal: product.price, shipping_fee: wilaya.desk_price, total_amount: expectedTotal,
  });
  await api.dispose();
});
