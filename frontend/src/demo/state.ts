// Demo data, kept in this browser only. Never used by the normal build (see ADR-0004).
import type { components } from '../api/schema';
import seedProducts from './products.json';
import seedWilayas from './wilayas.json';

type S = components['schemas'];
export type Product = S['ProductOut'];
export type Wilaya = S['WilayaOut'];
export type Order = S['OrderOut'];
export type Shop = S['ShopSettingsOut'];
export interface DemoState { shop: Shop; products: Product[]; wilayas: Wilaya[]; orders: Order[] }

const KEY = 'accessory_demo_v2'; // change it when the sample data changes, or returning visitors keep the old data

/** Not a secret: shown in the banner, and it only opens the visitor's own sample data. */
export const DEMO_ADMIN = { email: 'demo@example.com', password: 'demo1234' };

const uuid = (kind: number, n: number) =>
  `00000000-0000-4000-800${kind}-${String(n).padStart(12, '0')}`;

type SeedOrder = [name: string, phone: string, wilaya: number, commune: string, type: 'home' | 'desk',
  lines: [product: number, qty: number][], status: Order['status'], hoursAgo: number, notes: string | null];

// Fake customers, close to DEMO_ORDERS in backend/app/seed.py.
const SEED_ORDERS: SeedOrder[] = [
  ['ياسين بن مرادي', '0550000001', 16, 'سيدي امحمد', 'home', [[0, 1]], 'pending', 1, 'يرجى إرسال غطاء بلون بني لجهاز آيفون 13 برو'],
  ['عبد القادر بلحاج', '0770000002', 9, 'أولاد يعيش', 'home', [[1, 1]], 'shipped', 20, 'مع كابل شحن Type-C للآيباد'],
  ['سعاد جلالي', '0660000003', 31, 'بير الجير', 'desk', [[2, 1]], 'completed', 50, null],
  ['Amina Kaci', '0550000004', 25, 'Constantine', 'home', [[3, 2], [0, 1]], 'cancelled', 75, null],
];

export function wilayaLabel(w: Wilaya): string {
  return `${String(w.code).padStart(2, '0')} - ${w.name_ar}`;
}

export function createInitialState(now = Date.now()): DemoState {
  const products: Product[] = seedProducts.map((p, i) => {
    const at = new Date(now - (i + 1) * 86_400_000).toISOString();
    return {
      id: uuid(1, i + 1), slug: p.id, title: p.title, description: p.description, price: p.price,
      compare_price: p.comparePrice ?? null, category: p.category, images: p.images, features: p.features,
      in_stock: p.inStock, created_at: at, updated_at: at,
    };
  });
  const wilayas: Wilaya[] = seedWilayas.map((w) => ({
    code: w.code, name_ar: w.nameAr, name_fr: w.nameFr, home_price: w.homePrice, desk_price: w.deskPrice, available: w.available,
  }));
  const orders = SEED_ORDERS.map(([name, phone, code, commune, type, lines, status, hoursAgo, notes], i): Order => {
    const wilaya = wilayas.find((w) => w.code === code)!;
    const items = lines.map(([p, quantity]) => ({
      product_id: products[p].id, title: products[p].title, unit_price: products[p].price, quantity,
      line_total: products[p].price * quantity, image: products[p].images[0] ?? null,
    }));
    const subtotal = items.reduce((sum, l) => sum + l.line_total, 0);
    const fee = type === 'home' ? wilaya.home_price : wilaya.desk_price;
    const at = new Date(now - hoursAgo * 3_600_000);
    return {
      id: uuid(2, i + 1), number: `ORD-${yymmdd(at)}-DEM${String.fromCharCode(65 + i)}2`,
      customer_name: name, customer_phone: phone, wilaya_code: code, wilaya_name: wilayaLabel(wilaya), commune,
      shipping_type: type, shipping_fee: fee, subtotal, total_amount: subtotal + fee, status, notes, items,
      created_at: at.toISOString(), updated_at: at.toISOString(),
    };
  });
  return {
    shop: {
      store_name: 'الفخامة لإكسسوارات الهواتف',
      whatsapp_number: '+213000000000', // not a real number, so nobody gets messages from the demo
      currency: 'دج', allow_whatsapp_order: true, allow_dashboard_order: true,
    },
    products, wilayas, orders,
  };
}

export const yymmdd = (d: Date): string => d.toISOString().slice(2, 10).replace(/-/g, '');

let memory: DemoState | null = null; // fallback when storage is blocked (private mode)

export function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DemoState;
  } catch { /* blocked or corrupted: use a fresh copy */ }
  const state = memory ?? createInitialState();
  saveState(state);
  return state;
}

export function saveState(state: DemoState): void {
  memory = state;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* keep it in memory */ }
}

export function resetState(): void {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
}
