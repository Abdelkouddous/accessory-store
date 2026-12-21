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
    fetchMock.mockImplementation(async () => json(200, []));
    await request('GET', '/products', { query: { category: 'cases', q: '', in_stock: undefined, limit: 5 } });
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/v1/products?category=cases&limit=5');
  });

  it('adds the bearer token only when auth is requested, never in the URL', async () => {
    token = 'secret-token';
    fetchMock.mockImplementation(async () => json(200, {}));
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
    fetchMock.mockImplementation(async () => json(503, { detail: 'busy' }));
    await expect(request('POST', '/orders', { body: {}, context: 'order' })).rejects.toMatchObject({ status: 503 });
    fetchMock.mockReset().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request('POST', '/orders', { body: {}, context: 'order' })).rejects.toMatchObject({ status: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends JSON bodies and returns undefined for 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(request('DELETE', '/admin/products/x', { auth: true })).resolves.toBeUndefined();
    fetchMock.mockImplementation(async () => json(201, { id: 1 }));
    await request('POST', '/orders', { body: { a: 1 } });
    const init = fetchMock.mock.calls[1][1];
    expect(init.body).toBe('{"a":1}');
    expect(init.headers['Content-Type']).toBe('application/json');
  });

  it('calls onUnauthorized on an admin 401, but not on a failed login', async () => {
    fetchMock.mockImplementation(async () => json(401, { detail: 'Not authenticated' }));
    await expect(request('GET', '/admin/stats', { auth: true })).rejects.toMatchObject({ message: MESSAGES.sessionExpired });
    expect(unauthorized).toHaveBeenCalledTimes(1);
    await expect(request('POST', '/auth/login', { body: {}, context: 'login' })).rejects.toMatchObject({ message: MESSAGES.loginFailed });
    expect(unauthorized).toHaveBeenCalledTimes(1);
  });

  it('waits 70 s until the server first answers, then 20 s per request', async () => {
    vi.useFakeTimers();
    try {
      // Never answers; rejects only when the request's own AbortSignal fires.
      const hang = (_: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => {
        init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
      const track = (p: Promise<unknown>) => {
        const state = { settled: false, error: undefined as ApiError | undefined };
        p.catch((e: ApiError) => { state.settled = true; state.error = e; });
        return state;
      };

      fetchMock.mockImplementation(hang);
      const first = track(request<never>('POST', '/orders', { body: {} }));
      await vi.advanceTimersByTimeAsync(69_999);
      expect(first.settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(first.settled).toBe(true);
      expect(first.error?.status).toBe(0);

      // A timeout is not an answer: the next request still gets the cold-start allowance.
      const stillCold = track(request<never>('POST', '/orders', { body: {} }));
      await vi.advanceTimersByTimeAsync(20_000);
      expect(stillCold.settled).toBe(false);
      await vi.advanceTimersByTimeAsync(50_000);
      expect(stillCold.settled).toBe(true);

      // Once the server has answered, requests time out after 20 s.
      fetchMock.mockResolvedValueOnce(json(200, {}));
      await request('POST', '/orders', { body: {} });
      fetchMock.mockImplementation(hang);
      const warm = track(request<never>('POST', '/orders', { body: {} }));
      await vi.advanceTimersByTimeAsync(19_999);
      expect(warm.settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(warm.settled).toBe(true);
      expect(warm.error?.status).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('always gives POST /orders the long timeout, even when the server is awake', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementationOnce(async () => json(200, {}));
      await request('GET', '/shop'); // server is awake now
      fetchMock.mockImplementation((_: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => {
        init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }));
      let settled = false;
      const order = request<never>('POST', '/orders', { body: {}, context: 'order' }).catch((e: ApiError) => { settled = true; return e; });
      await vi.advanceTimersByTimeAsync(69_999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      // No answer: the order may exist, so the message must not invite a resubmit.
      expect((await order).message).toBe(MESSAGES.orderMaybeSent);
    } finally {
      vi.useRealTimers();
    }
  });

  it('treats a server idle for more than 10 minutes as asleep again (Render free tier)', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementationOnce(async () => json(200, {}));
      await request('GET', '/shop');
      vi.setSystemTime(Date.now() + 11 * 60_000);
      fetchMock.mockImplementation((_: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => {
        init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }));
      let settled = false;
      const p = request<never>('PATCH', '/admin/shop', { auth: true, body: {} }).catch(() => { settled = true; });
      await vi.advanceTimersByTimeAsync(20_000);
      expect(settled).toBe(false); // would have timed out at 20 s if considered awake
      await vi.advanceTimersByTimeAsync(50_000);
      await p;
      expect(settled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a network error on an order says it may have been sent; on a GET it says retry', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request('POST', '/orders', { body: {}, context: 'order' })).rejects.toMatchObject({ status: 0, message: MESSAGES.orderMaybeSent });
    await expect(request('GET', '/shop')).rejects.toMatchObject({ status: 0, message: MESSAGES.network });
  });

  it.each(['PATCH', 'DELETE'] as const)('never retries a %s', async (method) => {
    fetchMock.mockImplementation(async () => json(503, { detail: 'busy' }));
    await expect(request(method, '/admin/products/x', { auth: true })).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after the second 503 on a GET and logs the server error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockImplementation(async () => json(503, { detail: 'down' }));
    await expect(request('GET', '/shop')).rejects.toMatchObject({ status: 503, message: MESSAGES.server });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith('API error', 503, { detail: 'down' });
    log.mockRestore();
  });

  it('does not log out on a 401 from a public call', async () => {
    fetchMock.mockImplementation(async () => json(401, { detail: 'x' }));
    await expect(request('GET', '/shop')).rejects.toMatchObject({ status: 401 });
    expect(unauthorized).not.toHaveBeenCalled();
  });

  it('keeps false query values (e.g. available_only=false)', async () => {
    fetchMock.mockImplementation(async () => json(200, []));
    await request('GET', '/shipping/wilayas', { query: { available_only: false } });
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/v1/shipping/wilayas?available_only=false');
  });

  it('turns a non-JSON success (e.g. the SPA index.html) into an Arabic ApiError', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockResolvedValue(new Response('<!doctype html><html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } }));
    await expect(request('GET', '/products')).rejects.toMatchObject({ name: 'ApiError', message: MESSAGES.server });
    log.mockRestore();
  });
});
