// Admin tests run the REAL api client + session code against a fake backend behind fetch,
// so URL building, auth headers, snake/camel mapping and the 401 → logout path are covered together.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MESSAGES } from '../../api/errors';
import { configureHttp } from '../../api/http';
import AdminApp from '../admin/AdminApp';

type Call = { method: string; path: string; auth?: string; body?: unknown };
let calls: Call[];
let token: string;
let orders: Record<string, unknown>[];
let conflictOnPatch: boolean;
let wilayas: Record<string, unknown>[];
let ordersTotal: number | undefined;

const order = (over: Record<string, unknown> = {}) => ({
  id: 'o-1', number: 'ORD-261221-AAAAA', customer_name: 'Yacine', customer_phone: '0550123456',
  wilaya_code: 16, wilaya_name: '16 - الجزائر العاصمة', commune: 'Alger', shipping_type: 'home',
  shipping_fee: 350, subtotal: 2400, total_amount: 2750, status: 'pending', notes: null,
  items: [{ product_id: 'p-1', title: 'حقيبة', unit_price: 2400, quantity: 1, line_total: 2400, image: null }],
  created_at: '2026-12-21T10:00:00Z', updated_at: '2026-12-21T10:00:00Z', ...over,
});
const product = { id: 'p-1', slug: 'prod-1', title: 'حقيبة هاتف', description: 'd', price: 2400, compare_price: 3500,
  category: 'cases', images: ['https://e.com/a.jpg'], features: [], in_stock: true, created_at: 'x', updated_at: 'x' };
const stats = { orders_by_status: { pending: 1, shipped: 0, completed: 0, cancelled: 0 }, orders_today: 1,
  revenue_completed: 0, revenue_pending_cod: 2750, products_total: 1, products_out_of_stock: 0 };
const shop = { store_name: 'الفخامة', whatsapp_number: '+213550123456', currency: 'دج', allow_whatsapp_order: true, allow_dashboard_order: true };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function fakeBackend(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  const path = url.pathname.replace('/api/v1', '');
  const auth = (init?.headers as Record<string, string>)?.Authorization;
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const method = init?.method ?? 'GET';
  calls.push({ method, path: path + url.search, auth, body });
  const authed = auth === `Bearer ${token}`;

  if (path === '/auth/login') {
    return body.password === 'right-password' ? json(200, { access_token: token, token_type: 'bearer', expires_in: 28800 }) : json(401, { detail: 'Invalid email or password' });
  }
  if (path.startsWith('/admin') || path === '/auth/me') { if (!authed) return json(401, { detail: 'Not authenticated' }); }
  if (path === '/auth/me') return json(200, { id: 'a-1', email: 'admin@example.com' });
  if (path === '/admin/stats') return json(200, stats);
  if (path === '/shop') return json(200, shop);
  if (path === '/admin/orders') {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    return json(200, { items: orders.slice(offset, offset + 50), total: ordersTotal ?? orders.length, limit: 50, offset });
  }
  if (path === '/shipping/wilayas') return json(200, wilayas);
  const w = path.match(/^\/admin\/shipping\/wilayas\/(\d+)$/);
  if (w && method === 'PATCH') {
    const row = wilayas.find((x) => x.code === Number(w[1]))!;
    Object.assign(row, body);
    return json(200, row);
  }
  if (path === '/admin/shop' && method === 'PATCH') return json(200, { ...shop, ...body });
  const m = path.match(/^\/admin\/orders\/([^/]+)\/status$/);
  if (m && method === 'PATCH') {
    const o = orders.find((x) => x.id === m[1])!;
    if (conflictOnPatch) { Object.assign(o, { status: 'shipped' }); return json(409, { detail: "Cannot change an order from 'shipped' to 'cancelled'" }); }
    Object.assign(o, { status: body.status });
    return json(200, o);
  }
  if (path === '/products') return json(200, { items: [product], total: 1, limit: 100, offset: 0 });
  if (path === `/admin/products/${product.id}` && method === 'PATCH') return json(200, { ...product, ...body });
  return json(404, { detail: 'Not found' });
}

beforeEach(() => {
  calls = [];
  token = 'jwt-token-123';
  orders = [order()];
  conflictOnPatch = false;
  ordersTotal = undefined;
  wilayas = [{ code: 16, name_ar: 'الجزائر العاصمة', name_fr: 'Alger', home_price: 350, desk_price: 200, available: true }];
  sessionStorage.clear();
  localStorage.clear();
  configureHttp({ baseUrl: 'http://api.test/api/v1', fetch: vi.fn(fakeBackend) as unknown as typeof fetch, resetFirstRequest: true });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function signIn(user: ReturnType<typeof userEvent.setup>, password = 'right-password') {
  await user.type(screen.getByLabelText('البريد الإلكتروني'), 'admin@example.com');
  await user.type(screen.getByLabelText('كلمة المرور'), password);
  await user.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
}

describe('AdminApp', () => {
  it('shows only the login form and calls no admin endpoint before login', () => {
    render(<AdminApp onBackToStore={() => undefined} />);
    expect(screen.getByLabelText('كلمة المرور')).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('wrong password: Arabic error, password cleared, still signed out', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user, 'wrong');
    expect((await screen.findByRole('alert')).textContent).toBe(MESSAGES.loginFailed);
    expect((screen.getByLabelText('كلمة المرور') as HTMLInputElement).value).toBe('');
    expect(sessionStorage.getItem('admin_session')).toBeNull();
  });

  it('login stores the token in sessionStorage only and loads server stats with the bearer token', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    expect(await screen.findByText('مبالغ قيد التحصيل (الدفع عند الاستلام)')).toBeTruthy();
    const stored = JSON.parse(sessionStorage.getItem('admin_session')!);
    expect(stored.token).toBe(token);
    expect(stored.expiresAt).toBeGreaterThan(Date.now() + 7 * 3600_000);
    expect(localStorage.length).toBe(0);
    const statsCall = calls.find((c) => c.path === '/admin/stats')!;
    expect(statsCall.auth).toBe(`Bearer ${token}`);
    expect(calls.every((c) => !c.path.includes(token))).toBe(true); // never in a URL
  });

  it('offers only the allowed next statuses, confirms a cancel, and has no delete button', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    const card = (await screen.findByText('ORD-261221-AAAAA')).closest('li')!;
    expect(within(card).getByRole('button', { name: 'تم الشحن' })).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'إلغاء الطلب' })).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'تم التسليم والدفع' })).toBeNull(); // not from pending
    expect(within(card).queryByRole('button', { name: /حذف/ })).toBeNull();

    await user.click(within(card).getByRole('button', { name: 'إلغاء الطلب' }));
    expect(window.confirm).toHaveBeenCalled();
    await waitFor(() => expect(within(card).queryByRole('button', { name: 'تم الشحن' })).toBeNull()); // final
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ path: '/admin/orders/o-1/status', body: { status: 'cancelled' } });
  });

  it('an expired or revoked token sends the admin back to login with a notice', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await screen.findByText('ORD-261221-AAAAA');
    token = 'rotated'; // the server no longer accepts the stored token
    await user.click(screen.getByRole('button', { name: /المنتجات/ })); // products list is public, so…
    await user.click(screen.getByRole('button', { name: /الطلبات/ }));  // …come back to orders: admin call → 401
    expect(await screen.findByText(MESSAGES.sessionExpired)).toBeTruthy();
    expect(screen.getByLabelText('كلمة المرور')).toBeTruthy();
    expect(sessionStorage.getItem('admin_session')).toBeNull();
  });

  it('a tampered stored session is rejected on load', async () => {
    sessionStorage.setItem('admin_session', JSON.stringify({ token: 'forged', expiresAt: Date.now() + 3600_000 }));
    render(<AdminApp onBackToStore={() => undefined} />);
    expect(await screen.findByText(MESSAGES.sessionExpired)).toBeTruthy();
    expect(sessionStorage.getItem('admin_session')).toBeNull();
  });

  it('editing a product sends only the changed fields', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await user.click(await screen.findByRole('button', { name: /المنتجات/ }));
    await user.click(await screen.findByRole('button', { name: 'تعديل حقيبة هاتف' }));
    const price = screen.getByLabelText('السعر (دج)');
    await user.clear(price);
    await user.type(price, '2600');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')).toBeTruthy());
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch.path).toBe('/admin/products/p-1');
    expect(patch.body).toEqual({ price: 2600 }); // exactly: nothing unchanged is sent
  });

  it('logout clears the session', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await user.click(await screen.findByRole('button', { name: 'خروج' }));
    expect(screen.getByLabelText('كلمة المرور')).toBeTruthy();
    expect(sessionStorage.getItem('admin_session')).toBeNull();
  });

  it('409 on a status change: the Arabic message stays visible after the list reloads, stats refresh', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    conflictOnPatch = true; // someone else shipped it meanwhile
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    const card = (await screen.findByText('ORD-261221-AAAAA')).closest('li')!;
    const statsBefore = calls.filter((c) => c.path === '/admin/stats').length;
    await user.click(within(card).getByRole('button', { name: 'إلغاء الطلب' }));
    await waitFor(() => expect(calls.filter((c) => c.path.startsWith('/admin/orders?')).length).toBe(2)); // reloaded
    expect(screen.getByText('لا يمكن تغيير حالة هذا الطلب بهذه الطريقة')).toBeTruthy();
    expect(calls.filter((c) => c.path === '/admin/stats').length).toBeGreaterThan(statsBefore);
  });

  it('signs out by itself when the token expires', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<AdminApp onBackToStore={() => undefined} />);
      await signIn(user);
      await screen.findByText('ORD-261221-AAAAA');
      await act(async () => { await vi.advanceTimersByTimeAsync(8 * 3600_000 + 1000); });
      expect(screen.getByText(MESSAGES.sessionExpired)).toBeTruthy();
      expect(sessionStorage.getItem('admin_session')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('restores a valid stored session after checking it with the server', async () => {
    sessionStorage.setItem('admin_session', JSON.stringify({ token, expiresAt: Date.now() + 3600_000 }));
    render(<AdminApp onBackToStore={() => undefined} />);
    expect(await screen.findByText('ORD-261221-AAAAA')).toBeTruthy();
    expect(calls[0]).toMatchObject({ path: '/auth/me', auth: `Bearer ${token}` });
    expect(screen.getByText('admin@example.com')).toBeTruthy();
  });

  it('ignores a late 401 for an older token (e.g. sent before a re-login)', async () => {
    const { configureHttp: cfg, request } = await import('../../api/http');
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await screen.findByText('ORD-261221-AAAAA');
    // A request that went out with an old token comes back 401 now:
    cfg({ getToken: () => 'old-token' });
    await expect(request('GET', '/admin/stats', { auth: true })).rejects.toMatchObject({ status: 401 });
    cfg({ getToken: () => JSON.parse(sessionStorage.getItem('admin_session') ?? 'null')?.token ?? null });
    expect(screen.queryByLabelText('كلمة المرور')).toBeNull(); // still signed in
    expect(sessionStorage.getItem('admin_session')).not.toBeNull();
  });

  it('search is debounced: one request after typing a whole order number', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await screen.findByText('ORD-261221-AAAAA');
    const before = calls.filter((c) => c.path.startsWith('/admin/orders?')).length;
    await user.type(screen.getByLabelText('بحث في الطلبات'), 'ORD-261221');
    await waitFor(() => expect(calls.filter((c) => c.path.includes('q=ORD-261221')).length).toBe(1));
    expect(calls.filter((c) => c.path.startsWith('/admin/orders?')).length - before).toBe(1);
  });

  it('load more appends the next page without duplicating rows that shifted', async () => {
    const user = userEvent.setup();
    orders = Array.from({ length: 51 }, (_, i) => order({ id: `o-${i}`, number: `ORD-261221-${String(i).padStart(5, 'A')}` }));
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await screen.findByText('ORD-261221-AAAA0');
    orders.unshift(order({ id: 'o-new', number: 'ORD-261221-NEWWW' })); // a new order shifts every offset
    ordersTotal = orders.length;
    await user.click(screen.getByRole('button', { name: /عرض المزيد/ }));
    await waitFor(() => expect(screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('ORD-261221-')).length).toBe(51));
    const numbers = screen.getAllByText(/^ORD-261221-/).map((n) => n.textContent);
    expect(new Set(numbers).size).toBe(numbers.length); // no duplicates
  });

  it('shipping: PATCH sends only the changed price, and an emptied price cannot be saved', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await user.click(await screen.findByRole('button', { name: /أسعار التوصيل/ }));
    const home = await screen.findByLabelText('سعر التوصيل للمنزل - الجزائر العاصمة');
    await user.clear(home);
    expect(screen.getByText('أدخل سعراً صحيحاً')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'حفظ' })).toBeNull();
    await user.type(home, '400');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(calls.find((c) => c.path === '/admin/shipping/wilayas/16')).toBeTruthy());
    expect(calls.find((c) => c.path === '/admin/shipping/wilayas/16')!.body).toEqual({ home_price: 400 });
  });

  it('product form: empty or invalid price is rejected, typing keeps focus, Escape closes and returns focus', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await user.click(await screen.findByRole('button', { name: /المنتجات/ }));
    const editBtn = await screen.findByRole('button', { name: 'تعديل حقيبة هاتف' });
    await user.click(editBtn);
    expect(document.activeElement).toBe(screen.getByLabelText('اسم المنتج'));
    await user.type(screen.getByLabelText('اسم المنتج'), ' جديدة');
    expect(document.activeElement).toBe(screen.getByLabelText('اسم المنتج')); // focus didn't jump
    const price = screen.getByLabelText('السعر (دج)') as HTMLInputElement;
    await user.clear(price);
    await user.click(screen.getByRole('button', { name: 'حفظ' }));
    expect(price.validity.valueMissing).toBe(true); // empty: the browser's required check blocks the submit
    await user.type(price, '12a');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));
    expect((await screen.findByRole('alert')).textContent).toBe('أدخل سعراً صحيحاً بالدينار');
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'تعديل حقيبة هاتف' }));
  });

  it('settings: only changed fields are sent; no-op save says so', async () => {
    const user = userEvent.setup();
    render(<AdminApp onBackToStore={() => undefined} />);
    await signIn(user);
    await user.click(await screen.findByRole('button', { name: /الإعدادات/ }));
    await user.click(await screen.findByRole('button', { name: 'حفظ الإعدادات' }));
    expect(screen.getByText('لا توجد تغييرات للحفظ')).toBeTruthy();
    await user.click(screen.getByLabelText(/الطلب والتأكيد عبر واتساب/));
    await user.click(screen.getByRole('button', { name: 'حفظ الإعدادات' }));
    await waitFor(() => expect(calls.find((c) => c.path === '/admin/shop')).toBeTruthy());
    expect(calls.find((c) => c.path === '/admin/shop')!.body).toEqual({ allow_whatsapp_order: false });
  });
});
