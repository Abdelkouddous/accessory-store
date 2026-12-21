// The single HTTP entry point for the API.
// - Base URL from VITE_API_URL (+ /api/v1). Missing in a production build = configuration error,
//   raised on the first request (call `getBaseUrl()` at startup to fail earlier).
// - Timeouts: 70 s until the server first answers (free-tier cold start), 20 s afterwards.
//   Worst case for a GET: two attempts, up to 90 s before an error is shown.
// - GET is retried once on a network error or 502/503/504.
//   POST/PATCH/DELETE are NEVER retried: a duplicate POST /orders would create a second COD order.
// - The bearer token is added only when `auth: true`, and never put in a URL or a log.
import { ApiError, type ErrorContext, MESSAGES, networkError, toApiError } from './errors';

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

export function getBaseUrl(): string {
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

interface RawResponse { status: number; ok: boolean; body: unknown; json: boolean }

/** One attempt: fetch AND read the body under the same timeout, so a stalled body can't hang forever. */
async function once(method: Method, url: string, opts: RequestOptions): Promise<RawResponse> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth) {
    const token = tokenGetter();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), firstRequestDone ? TIMEOUT_MS : FIRST_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal,
    });
    firstRequestDone = true; // the server answered: no more cold-start allowance
    if (res.status === 204) return { status: 204, ok: true, body: undefined, json: true };
    const text = await res.text(); // always consume the body (also on retried 5xx) so the connection is freed
    try {
      return { status: res.status, ok: res.ok, body: text ? JSON.parse(text) : null, json: true };
    } catch {
      return { status: res.status, ok: res.ok, body: null, json: false };
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function request<T>(method: Method, path: string, opts: RequestOptions = {}): Promise<T> {
  const url = buildUrl(path, opts.query);
  const context = opts.context ?? (opts.auth ? 'admin' : 'public');
  // GET: one retry on a network error or 502/503/504 (cold start, deploy). Writes: never.
  const attempts = method === 'GET' ? 2 : 1;

  let res: RawResponse | undefined;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      res = await once(method, url, opts);
    } catch (err) {
      if (attempt < attempts) continue;
      throw networkError(err);
    }
    if (RETRYABLE.has(res.status) && attempt < attempts) continue;
    break;
  }
  res = res as RawResponse;

  if (!res.ok) {
    const error = toApiError(res.status, res.body, context);
    if (res.status === 401 && opts.auth && context !== 'login') onUnauthorized?.();
    if (res.status >= 500) console.error('API error', res.status, res.body);
    throw error;
  }
  if (!res.json) {
    // e.g. VITE_API_URL points at the static site, whose SPA rewrite answers 200 with index.html.
    console.error('API returned a non-JSON response', res.status, url);
    throw new ApiError(res.status, MESSAGES.server);
  }
  return res.body as T;
}

export { ApiError };
