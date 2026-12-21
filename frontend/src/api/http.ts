// The single HTTP entry point for the API.
// - Base URL from VITE_API_URL (+ /api/v1). Missing in a production build = configuration error.
// - Timeouts: 70 s for the first request (free-tier cold start), 20 s afterwards.
// - GET is retried once on a network error or 502/503/504.
//   POST/PATCH/DELETE are NEVER retried: a duplicate POST /orders would create a second COD order.
// - The bearer token is added only when `auth: true`, and never put in a URL or a log.
import { ApiError, type ErrorContext, networkError, toApiError } from './errors';

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  auth?: boolean;
  context?: ErrorContext;
}

const FIRST_TIMEOUT_MS = 70_000;
const TIMEOUT_MS = 20_000;
const RETRYABLE = new Set([502, 503, 504]);
const DEV_FALLBACK = 'http://localhost:8000';

interface Env { PROD?: boolean; VITE_API_URL?: string }

export function resolveBaseUrl(env: Env): string {
  const raw = env.VITE_API_URL?.trim();
  if (!raw) {
    if (env.PROD) throw new Error('VITE_API_URL is not set: the storefront cannot reach the API.');
    return `${DEV_FALLBACK}/api/v1`;
  }
  return `${raw.replace(/\/+$/, '')}/api/v1`;
}

// --- module state, injectable for tests ---------------------------------------------------
let baseUrl: string | null = null;
let tokenGetter: () => string | null = () => null;
let onUnauthorized: (() => void) | null = null;
let firstRequestDone = false;
let fetchImpl: typeof fetch = (input, init) => fetch(input, init);

export function configureHttp(opts: {
  baseUrl?: string;
  getToken?: () => string | null;
  onUnauthorized?: (() => void) | null;
  fetch?: typeof fetch;
  resetFirstRequest?: boolean;
}): void {
  if (opts.baseUrl !== undefined) baseUrl = opts.baseUrl;
  if (opts.getToken) tokenGetter = opts.getToken;
  if (opts.onUnauthorized !== undefined) onUnauthorized = opts.onUnauthorized;
  if (opts.fetch) fetchImpl = opts.fetch;
  if (opts.resetFirstRequest) firstRequestDone = false;
}

function getBaseUrl(): string {
  if (baseUrl === null) baseUrl = resolveBaseUrl(import.meta.env as Env);
  return baseUrl;
}

export function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(getBaseUrl() + path);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  return url.toString();
}

async function once(method: Method, url: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth) {
    const token = tokenGetter();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), firstRequestDone ? TIMEOUT_MS : FIRST_TIMEOUT_MS);
  try {
    return await fetchImpl(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function request<T>(method: Method, path: string, opts: RequestOptions = {}): Promise<T> {
  const url = buildUrl(path, opts.query);
  const context = opts.context ?? (opts.auth ? 'admin' : 'public');
  const attempts = method === 'GET' ? 2 : 1;

  let res: Response | undefined;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      res = await once(method, url, opts);
    } catch (err) {
      if (attempt < attempts) continue;
      throw networkError(err);
    } finally {
      firstRequestDone = true;
    }
    if (RETRYABLE.has(res.status) && attempt < attempts) continue;
    break;
  }
  if (!res) throw networkError();

  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = toApiError(res.status, body, context);
    if (res.status === 401 && opts.auth && context !== 'login') onUnauthorized?.();
    if (res.status >= 500 || error.status === 0) console.error('API error', res.status, body);
    throw error;
  }
  return body as T;
}

export { ApiError };
