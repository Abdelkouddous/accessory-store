// The single HTTP entry point for the API.
// - Base URL from VITE_API_URL (+ /api/v1). Missing in a production build = configuration error,
//   raised on the first request (call `getBaseUrl()` at startup to fail earlier).
// - Timeouts: 70 s while the server may be asleep (never answered, or idle > 10 min) and always for
//   POST /orders; 20 s otherwise.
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
// Render's free tier sleeps after ~15 min idle: after this long without an answer, expect a cold start again.
const IDLE_COLD_START_MS = 10 * 60_000;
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
let onUnauthorized: ((sentToken: string | null) => void) | null = null;
let lastAnswerAt: number | null = null; // when the server last answered (any status)
let fetchImpl: typeof fetch = (input, init) => fetch(input, init);

export function configureHttp(opts: {
  baseUrl?: string;
  getToken?: () => string | null;
  onUnauthorized?: ((sentToken: string | null) => void) | null;
  fetch?: typeof fetch;
  resetFirstRequest?: boolean;
}): void {
  if (opts.baseUrl !== undefined) baseUrl = opts.baseUrl;
  if (opts.getToken) tokenGetter = opts.getToken;
  if (opts.onUnauthorized !== undefined) onUnauthorized = opts.onUnauthorized;
  if (opts.fetch) fetchImpl = opts.fetch;
  if (opts.resetFirstRequest) lastAnswerAt = null;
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

interface RawResponse { status: number; ok: boolean; body: unknown; json: boolean; sentToken: string | null }

/** One attempt: fetch AND read the body under the same timeout, so a stalled body can't hang forever. */
async function once(method: Method, url: string, opts: RequestOptions): Promise<RawResponse> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const sentToken = opts.auth ? tokenGetter() : null;
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`;
  const controller = new AbortController();
  const coldStart = lastAnswerAt === null || Date.now() - lastAnswerAt > IDLE_COLD_START_MS;
  // Orders always get the long timeout: giving up early on a slow POST that the server still completes
  // invites the customer to resubmit and create a duplicate cash-on-delivery order.
  const ms = coldStart || opts.context === 'order' ? FIRST_TIMEOUT_MS : TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetchImpl(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal,
    });
    lastAnswerAt = Date.now(); // the server answered: it's awake
    if (res.status === 204) return { status: 204, ok: true, body: undefined, json: true, sentToken };
    const text = await res.text(); // always consume the body (also on retried 5xx) so the connection is freed
    try {
      return { status: res.status, ok: res.ok, body: text ? JSON.parse(text) : null, json: true, sentToken };
    } catch {
      return { status: res.status, ok: res.ok, body: null, json: false, sentToken };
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
      throw networkError(err, context, method);
    }
    if (RETRYABLE.has(res.status) && attempt < attempts) continue;
    break;
  }
  res = res as RawResponse;

  if (!res.ok) {
    const error = toApiError(res.status, res.body, context);
    if (res.status === 401 && opts.auth && context !== 'login') onUnauthorized?.(res.sentToken);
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
