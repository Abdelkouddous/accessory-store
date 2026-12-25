// A stand-in for the API that runs in the browser, for the public portfolio demo only (ADR-0004).
// It plugs in under api/http.ts as `fetch`, so the UI, the mappers and the error messages are the real ones.
// It mirrors the rules in backend/app/modules/*: same paths, status codes and `detail` shapes.
import { NEXT_STATUSES } from '../api/orderStatus';
import type { components } from '../api/schema';
import { DEMO_ADMIN, loadState, saveState, wilayaLabel, yymmdd, type DemoState, type Order, type Product } from './state';
import { localize } from './translations';

type S = components['schemas'];
type Json = Record<string, unknown>;

const TOKEN = 'demo-session';
const SESSION_SECONDS = 8 * 3600;
const ADMIN: S['AdminOut'] = { id: '00000000-0000-4000-8003-000000000001', email: DEMO_ADMIN.email } as S['AdminOut'];
const NUMBER_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

class HttpError extends Error {
  constructor(readonly status: number, readonly detail: unknown) { super(`HTTP ${status}`); }
}
const invalid = (field: string, msg: string) => new HttpError(422, [{ type: 'value_error', loc: ['body', field], msg }]);

export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/[\s\-.()]/g, '');
  for (const prefix of ['+213', '00213', '213']) {
    if (digits.startsWith(prefix) && digits.length === prefix.length + 9) { digits = `0${digits.slice(prefix.length)}`; break; }
  }
  return /^0[567]\d{8}$/.test(digits) ? digits : null;
}

// ---------- field checks (what Pydantic does on the server) ----------
function text(body: Json, field: string, min: number, max: number): string {
  const v = body[field];
  if (typeof v !== 'string' || v.length < min || v.length > max) throw invalid(field, `Expected ${min}-${max} characters`);
  return v;
}
function int(body: Json, field: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  const v = body[field];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw invalid(field, 'Expected a whole number in range');
  return v;
}
function bool(body: Json, field: string): boolean {
  if (typeof body[field] !== 'boolean') throw invalid(field, 'Expected a boolean');
  return body[field] as boolean;
}
function list(body: Json, field: string, max: number, ok: (s: string) => boolean = () => true): string[] {
  const v = body[field];
  if (!Array.isArray(v) || v.length > max || !v.every((x) => typeof x === 'string' && ok(x))) throw invalid(field, 'Invalid list');
  return v as string[];
}
const isHttpUrl = (s: string) => { try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; } };

/** Reads only the known keys that are present, each through its check. Unknown keys are ignored, as on the server. */
function readFields(body: Json, checks: Record<string, () => unknown>): Json {
  return Object.fromEntries(Object.entries(checks).filter(([k]) => body[k] !== undefined).map(([k, check]) => [k, check()]));
}
const productChecks = (b: Json): Record<string, () => unknown> => ({
  title: () => text(b, 'title', 2, 255),
  description: () => text(b, 'description', 0, 5000),
  price: () => int(b, 'price', 0),
  compare_price: () => (b.compare_price === null ? null : int(b, 'compare_price', 0)),
  category: () => text(b, 'category', 2, 60),
  images: () => list(b, 'images', 10, isHttpUrl),
  features: () => list(b, 'features', 20),
  in_stock: () => bool(b, 'in_stock'),
});

// ---------- rules ----------
function createOrder(db: DemoState, body: Json): Order {
  const clean = (field: string) => {
    const v = text(body, field, 2, 120).trim().split(/\s+/).join(' ');
    if (v.length < 2) throw invalid(field, 'Too short');
    return v;
  };
  const customer_name = clean('customer_name');
  const phone = typeof body.customer_phone === 'string' ? normalizePhone(body.customer_phone) : null;
  if (!phone) throw invalid('customer_phone', 'Enter an Algerian mobile number, e.g. 0550 12 34 56');
  const code = int(body, 'wilaya_code', 1, 69);
  const commune = clean('commune');
  const type = body.shipping_type ?? 'home';
  if (type !== 'home' && type !== 'desk') throw invalid('shipping_type', "Expected 'home' or 'desk'");
  const lines = body.items;
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 20) throw invalid('items', 'Expected 1-20 items');
  lines.forEach((l: Json, i) => {
    const q = l.quantity ?? 1;
    if (typeof q !== 'number' || !Number.isInteger(q) || q < 1 || q > 20) {
      throw new HttpError(422, [{ type: 'value_error', loc: ['body', 'items', i, 'quantity'], msg: 'Expected 1-20' }]);
    }
  });
  const notes = body.notes == null ? null : text(body, 'notes', 0, 1000);

  if (!db.shop.allow_dashboard_order) throw new HttpError(403, 'Online ordering is closed; please order via WhatsApp');
  const wilaya = db.wilayas.find((w) => w.code === code);
  if (!wilaya?.available) throw new HttpError(422, 'Delivery is not available to this wilaya');

  const quantities = new Map<Product, number>();
  for (const { product_id: ref, quantity = 1 } of lines as { product_id: string; quantity?: number }[]) {
    const product = db.products.find((p) => p.id === ref || p.slug === ref);
    if (!product) throw new HttpError(422, `Unknown product: ${ref}`);
    if (!product.in_stock) throw new HttpError(409, `Out of stock: ${product.title}`);
    quantities.set(product, (quantities.get(product) ?? 0) + quantity);
  }
  if ([...quantities.values()].some((q) => q > 20)) throw new HttpError(422, 'At most 20 units per product');

  // Prices come from the demo's own catalog, never from the request body.
  const items = [...quantities].map(([p, quantity]) => ({
    product_id: p.id, title: p.title, unit_price: p.price, quantity, line_total: p.price * quantity, image: p.images[0] ?? null,
  }));
  const subtotal = items.reduce((sum, l) => sum + l.line_total, 0);
  const shipping_fee = type === 'home' ? wilaya.home_price : wilaya.desk_price;
  const now = new Date();
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => NUMBER_ALPHABET[n % NUMBER_ALPHABET.length]).join('');
  const order: Order = {
    id: crypto.randomUUID(), number: `ORD-${yymmdd(now)}-${suffix}`, customer_name, customer_phone: phone,
    wilaya_code: code, wilaya_name: wilayaLabel(wilaya), commune, shipping_type: type, shipping_fee, subtotal,
    total_amount: subtotal + shipping_fee, status: 'pending', notes, items,
    created_at: now.toISOString(), updated_at: now.toISOString(),
  };
  db.orders.unshift(order);
  return order;
}

function changeStatus(order: Order, next: unknown): Order {
  if (typeof next !== 'string' || !(next in NEXT_STATUSES)) throw invalid('status', 'Unknown status');
  const status = next as Order['status'];
  if (status === order.status) return order;
  if (!NEXT_STATUSES[order.status].includes(status)) {
    throw new HttpError(409, `Cannot change an order from '${order.status}' to '${status}'`);
  }
  order.status = status;
  order.updated_at = new Date().toISOString();
  return order;
}

function stats(db: DemoState): S['DashboardStats'] {
  const sum = (...st: Order['status'][]) => db.orders.filter((o) => st.includes(o.status)).reduce((n, o) => n + o.total_amount, 0);
  const count = (st: Order['status']) => db.orders.filter((o) => o.status === st).length;
  const today = new Date().toISOString().slice(0, 10);
  return {
    orders_by_status: { pending: count('pending'), shipped: count('shipped'), completed: count('completed'), cancelled: count('cancelled') },
    orders_today: db.orders.filter((o) => o.created_at.slice(0, 10) === today).length,
    revenue_completed: sum('completed'),
    revenue_pending_cod: sum('pending', 'shipped'),
    products_total: db.products.length,
    products_out_of_stock: db.products.filter((p) => !p.in_stock).length,
  };
}

function page<T>(items: T[], q: URLSearchParams) {
  const limit = Number(q.get('limit') ?? 20);
  const offset = Number(q.get('offset') ?? 0);
  return { items: items.slice(offset, offset + limit), total: items.length, limit, offset };
}

const includes = (q: string, ...fields: string[]) => fields.some((f) => f.toLowerCase().includes(q.toLowerCase()));

function found<T>(item: T | undefined, name: string): T {
  if (!item) throw new HttpError(404, `${name} not found`);
  return item;
}

function route(method: string, path: string, q: URLSearchParams, body: Json, token: string | null, db: DemoState): [number, unknown] {
  const is = (m: string, p: string) => method === m && path === p;
  const search = q.get('q') ?? '';

  // Public
  if (is('GET', '/shop')) return [200, db.shop];
  if (is('GET', '/products')) {
    return [200, page(db.products.filter((p) =>
      (!q.get('category') || p.category === q.get('category'))
      && (!q.get('in_stock') || String(p.in_stock) === q.get('in_stock'))
      && (!search || includes(search, p.title, p.description, localize(p.title), localize(p.description)))), q)];
  }
  if (is('GET', '/shipping/wilayas')) return [200, db.wilayas.filter((w) => q.get('available_only') === 'false' || w.available)];
  if (is('POST', '/orders')) return [201, createOrder(db, body)];
  if (is('POST', '/auth/login')) {
    if (String(body.email).toLowerCase() !== DEMO_ADMIN.email || body.password !== DEMO_ADMIN.password) {
      throw new HttpError(401, 'Invalid email or password');
    }
    return [200, { access_token: TOKEN, token_type: 'bearer', expires_in: SESSION_SECONDS } satisfies S['TokenResponse']];
  }

  // Admin
  if (path === '/auth/me' || path.startsWith('/admin/')) {
    if (token !== `Bearer ${TOKEN}`) throw new HttpError(401, 'Not authenticated');
  }
  if (is('GET', '/auth/me')) return [200, ADMIN];
  if (is('GET', '/admin/stats')) return [200, stats(db)];
  if (is('GET', '/admin/orders')) {
    return [200, page(db.orders.filter((o) =>
      (!q.get('status') || o.status === q.get('status'))
      && (!q.get('wilaya_code') || o.wilaya_code === Number(q.get('wilaya_code')))
      && (!search || includes(search, o.number, o.customer_name, localize(o.customer_name), o.customer_phone))), q)];
  }
  if (is('PATCH', '/admin/shop')) {
    return [200, Object.assign(db.shop, readFields(body, {
      store_name: () => text(body, 'store_name', 2, 120),
      whatsapp_number: () => {
        if (!/^\+?[0-9]{8,15}$/.test(String(body.whatsapp_number))) throw invalid('whatsapp_number', 'Invalid number');
        return body.whatsapp_number;
      },
      currency: () => text(body, 'currency', 1, 10),
      allow_whatsapp_order: () => bool(body, 'allow_whatsapp_order'),
      allow_dashboard_order: () => bool(body, 'allow_dashboard_order'),
    }))];
  }
  if (is('POST', '/admin/products')) {
    const slug = text(body, 'slug', 2, 120);
    if (!SLUG.test(slug)) throw invalid('slug', 'Invalid slug');
    const fields = { description: '', compare_price: null, images: [], features: [], in_stock: true, ...body };
    const now = new Date().toISOString();
    const checked = Object.fromEntries(Object.entries(productChecks(fields)).map(([k, check]) => [k, check()]));
    const product = { id: crypto.randomUUID(), slug, ...checked, created_at: now, updated_at: now } as Product;
    if (product.compare_price != null && product.compare_price <= product.price) {
      throw new HttpError(422, [{ type: 'value_error', loc: ['body'], msg: 'compare_price must be greater than price' }]);
    }
    if (db.products.some((p) => p.slug === slug)) throw new HttpError(409, 'A product with this slug already exists');
    db.products.unshift(product);
    return [201, product];
  }

  let m = path.match(/^\/admin\/orders\/([^/]+)\/status$/);
  if (method === 'PATCH' && m) return [200, changeStatus(found(db.orders.find((o) => o.id === m![1]), 'Order'), body.status)];

  m = path.match(/^\/admin\/products\/([^/]+)$/);
  if (m) {
    const product = found(db.products.find((p) => p.id === m![1]), 'Product');
    if (method === 'DELETE') { db.products = db.products.filter((p) => p !== product); return [204, null]; }
    if (method === 'PATCH') {
      const next = { ...product, ...readFields(body, productChecks(body)), updated_at: new Date().toISOString() } as Product;
      if (next.compare_price != null && next.compare_price <= next.price) throw new HttpError(422, 'compare_price must be greater than price');
      return [200, Object.assign(product, next)];
    }
  }

  m = path.match(/^\/admin\/shipping\/wilayas\/(\d+)$/);
  if (method === 'PATCH' && m) {
    return [200, Object.assign(found(db.wilayas.find((w) => w.code === Number(m![1])), 'Wilaya'), readFields(body, {
      home_price: () => int(body, 'home_price', 0),
      desk_price: () => int(body, 'desk_price', 0),
      available: () => bool(body, 'available'),
    }))];
  }
  throw new HttpError(404, 'Not Found');
}

export function createDemoFetch(latencyMs = 120): typeof fetch {
  return async (input, init) => {
    await new Promise((r) => setTimeout(r, latencyMs)); // short, so loading states are visible but not slow
    const url = new URL(String(input));
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Json) : {};
    const db = loadState();
    try {
      const [status, data] = route(
        init?.method ?? 'GET', url.pathname.replace(/^\/api\/v1/, ''), url.searchParams, body,
        new Headers(init?.headers).get('Authorization'), db,
      );
      if ((init?.method ?? 'GET') !== 'GET') saveState(db); // a rejected request throws first, so nothing is half-saved
      return new Response(status === 204 ? null : JSON.stringify(localize(data)), { status });
    } catch (err) {
      if (!(err instanceof HttpError)) throw err;
      return new Response(JSON.stringify({ detail: err.detail }), { status: err.status });
    }
  };
}
