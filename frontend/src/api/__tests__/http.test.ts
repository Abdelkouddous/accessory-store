import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, MESSAGES } from '../errors';
import { configureHttp, request, resolveBaseUrl } from '../http';

const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let token: string | null;
let unauthorized: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  fetchMock = vi.fn();
  token = null;
  unauthorized = vi.fn<() => void>();
  configureHttp({
    baseUrl: 'http://api.test/api/v1',
    fetch: fetchMock as unknown as typeof fetch,
    getToken: () => token,
    onUnauthorized: unauthorized,
    resetFirstRequest: true,
  });
});

describe('resolveBaseUrl', () => {
  it('appends /api/v1 and strips trailing slashes', () => {
    expect(resolveBaseUrl({ VITE_API_URL: 'https://api.example.com/' })).toBe('https://api.example.com/api/v1');
  });
  it('uses localhost in development when unset', () => {
    expect(resolveBaseUrl({ PROD: false })).toBe('http://localhost:8000/api/v1');
  });
  it('refuses to guess in a production build', () => {
    expect(() => resolveBaseUrl({ PROD: true, VITE_API_URL: ' ' })).toThrow(/VITE_API_URL/);
  });
});

describe('request', () => {
  it('builds the URL with query params and skips empty ones', async () => {
    fetchMock.mockResolvedValue(json(200, []));
    await request('GET', '/products', { query: { category: 'cases', q: '', in_stock: undefined, limit: 5 } });
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/v1/products?category=cases&limit=5');
  });

  it('adds the bearer token only when auth is requested, never in the URL', async () => {
    token = 'secret-token';
    fetchMock.mockResolvedValue(json(200, {}));
    await request('GET', '/shop');
    await request('GET', '/admin/stats', { auth: true });
    const [publicCall, adminCall] = fetchMock.mock.calls;
    expect(publicCall[1].headers.Authorization).toBeUndefined();
    expect(adminCall[1].headers.Authorization).toBe('Bearer secret-token');
    expect(String(adminCall[0])).not.toContain('secret-token');
  });

  it('retries a GET once on 503, then succeeds', async () => {
    fetchMock.mockResolvedValueOnce(json(503, { detail: 'waking up' })).mockResolvedValueOnce(json(200, { ok: 1 }));
    await expect(request('GET', '/shop')).resolves.toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries a GET once on a network error, then reports it in Arabic', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request('GET', '/shop')).rejects.toMatchObject({ status: 0, message: MESSAGES.network });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('NEVER retries a POST (a duplicate order would be a second COD order)', async () => {
    fetchMock.mockResolvedValue(json(503, { detail: 'busy' }));
    await expect(request('POST', '/orders', { body: {}, context: 'order' })).rejects.toMatchObject({ status: 503 });
    fetchMock.mockReset().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request('POST', '/orders', { body: {}, context: 'order' })).rejects.toMatchObject({ status: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends JSON bodies and returns undefined for 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(request('DELETE', '/admin/products/x', { auth: true })).resolves.toBeUndefined();
    fetchMock.mockResolvedValue(json(201, { id: 1 }));
    await request('POST', '/orders', { body: { a: 1 } });
    const init = fetchMock.mock.calls[1][1];
    expect(init.body).toBe('{"a":1}');
    expect(init.headers['Content-Type']).toBe('application/json');
  });

  it('calls onUnauthorized on an admin 401, but not on a failed login', async () => {
    fetchMock.mockResolvedValue(json(401, { detail: 'Not authenticated' }));
    await expect(request('GET', '/admin/stats', { auth: true })).rejects.toMatchObject({ message: MESSAGES.sessionExpired });
    expect(unauthorized).toHaveBeenCalledTimes(1);
    await expect(request('POST', '/auth/login', { body: {}, context: 'login' })).rejects.toMatchObject({ message: MESSAGES.loginFailed });
    expect(unauthorized).toHaveBeenCalledTimes(1);
  });

  it('uses a long timeout for the first request (cold start) and a shorter one after', async () => {
    vi.useFakeTimers();
    try {
      const pending = () => new Promise<Response>((_, reject) => {
        const signal = fetchMock.mock.calls.at(-1)![1].signal as AbortSignal;
        signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
      fetchMock.mockImplementation(() => pending());
      const first = request<never>('POST', '/orders', { body: {} }).catch((e: ApiError) => e);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(10_001);
      expect((await first).status).toBe(0);
      const second = request<never>('POST', '/orders', { body: {} }).catch((e: ApiError) => e);
      await vi.advanceTimersByTimeAsync(20_001);
      expect((await second).status).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
