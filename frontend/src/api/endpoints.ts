// One function per API call, typed against the generated OpenAPI schema:
// a contract change in docs/openapi.json breaks `tsc` here.
import { request } from './http';
import {
  fromOrderForm, fromProductChanges, fromProductForm, fromShopChanges, fromWilayaChanges,
  toOrder, toProduct, toShop, toStats, toWilaya,
} from './mappers';
import type { components, paths } from './schema';
import type {
  ApiOrder, ApiProduct, ApiShop, ApiStats, ApiWilaya, OrderForm, OrderStatus, ProductForm,
} from './types';

type S = components['schemas'];
type Query<P extends keyof paths, M extends 'get'> =
  paths[P][M] extends { parameters: { query?: infer Q } } ? NonNullable<Q> : never;

export interface Page<T> { items: T[]; total: number; limit: number; offset: number }

// ---------- public ----------
export const getShop = async (): Promise<ApiShop> =>
  toShop(await request<S['ShopSettingsOut']>('GET', '/shop'));

export async function listProducts(query?: Query<'/api/v1/products', 'get'>): Promise<Page<ApiProduct>> {
  const page = await request<S['ProductPage']>('GET', '/products', { query });
  return { ...page, items: page.items.map(toProduct) };
}

export async function listWilayas(query?: Query<'/api/v1/shipping/wilayas', 'get'>): Promise<ApiWilaya[]> {
  return (await request<S['WilayaOut'][]>('GET', '/shipping/wilayas', { query })).map(toWilaya);
}

/** Never retried (see http.ts): a duplicate would create a second cash-on-delivery order. */
export const placeOrder = async (form: OrderForm): Promise<ApiOrder> =>
  toOrder(await request<S['OrderOut']>('POST', '/orders', { body: fromOrderForm(form), context: 'order' }));

// ---------- auth ----------
export const login = (email: string, password: string): Promise<S['TokenResponse']> =>
  request<S['TokenResponse']>('POST', '/auth/login', { body: { email, password }, context: 'login' });

export const me = (): Promise<S['AdminOut']> => request<S['AdminOut']>('GET', '/auth/me', { auth: true });

// ---------- admin ----------
export async function listOrders(query?: Query<'/api/v1/admin/orders', 'get'>): Promise<Page<ApiOrder>> {
  const page = await request<S['OrderPage']>('GET', '/admin/orders', { query, auth: true });
  return { ...page, items: page.items.map(toOrder) };
}

export const getStats = async (): Promise<ApiStats> =>
  toStats(await request<S['DashboardStats']>('GET', '/admin/stats', { auth: true }));

export const setOrderStatus = async (orderId: string, status: OrderStatus): Promise<ApiOrder> =>
  toOrder(await request<S['OrderOut']>('PATCH', `/admin/orders/${encodeURIComponent(orderId)}/status`, {
    body: { status } satisfies S['OrderStatusUpdate'], auth: true, context: 'status',
  }));

export const createProduct = async (form: ProductForm): Promise<ApiProduct> =>
  toProduct(await request<S['ProductOut']>('POST', '/admin/products', {
    body: fromProductForm(form), auth: true, context: 'product',
  }));

export const updateProduct = async (id: string, changes: Partial<Omit<ProductForm, 'slug'>>): Promise<ApiProduct> =>
  toProduct(await request<S['ProductOut']>('PATCH', `/admin/products/${encodeURIComponent(id)}`, {
    body: fromProductChanges(changes), auth: true, context: 'product',
  }));

export const deleteProduct = (id: string): Promise<void> =>
  request<void>('DELETE', `/admin/products/${encodeURIComponent(id)}`, { auth: true, context: 'product' });

export const updateWilaya = async (
  code: number, changes: Partial<Pick<ApiWilaya, 'homePrice' | 'deskPrice' | 'available'>>,
): Promise<ApiWilaya> =>
  toWilaya(await request<S['WilayaOut']>('PATCH', `/admin/shipping/wilayas/${code}`, { body: fromWilayaChanges(changes), auth: true }));

export const updateShop = async (changes: Partial<ApiShop>): Promise<ApiShop> =>
  toShop(await request<S['ShopSettingsOut']>('PATCH', '/admin/shop', { body: fromShopChanges(changes), auth: true }));
