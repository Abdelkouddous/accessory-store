// API errors → one ApiError type with a message in the UI language, ready to show.
// The raw `detail` is kept for logging and never shown to customers.

import { messages, type Messages } from '../i18n';

export type ErrorContext = 'public' | 'order' | 'login' | 'admin' | 'status' | 'product';

export class ApiError extends Error {
  constructor(
    public readonly status: number, // 0 = network error or timeout
    message: string,
    public readonly field?: string,
    public readonly detail?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** A live view of one dictionary section: the text is read in the language in use at that moment. */
function current<T extends object>(section: (m: Messages) => T): Readonly<T> {
  return new Proxy({} as T, { get: (_, key) => section(messages())[key as keyof T] });
}

export const MESSAGES = current((m) => m.errors);
export const FIELD_MESSAGES = current((m) => m.fieldErrors);

/** First field named in a FastAPI 422 `detail` list, e.g. loc ["body","customer_phone"] → "customer_phone". */
function firstField(detail: unknown): string | undefined {
  if (!Array.isArray(detail)) return undefined;
  for (const d of detail) {
    const loc = (d as { loc?: unknown[] })?.loc;
    if (Array.isArray(loc)) {
      const name = [...loc].reverse().find((x) => typeof x === 'string' && x !== 'body' && x !== 'query');
      if (typeof name === 'string') return name;
    }
  }
  return undefined;
}

function detailText(detail: unknown): string {
  return typeof detail === 'string' ? detail : '';
}

/** Build an ApiError from an HTTP status and parsed JSON body (FastAPI `{detail: string | list}`). */
export function toApiError(status: number, body: unknown, context: ErrorContext): ApiError {
  const detail = (body as { detail?: unknown } | null)?.detail;
  const text = detailText(detail);

  if (status === 401) {
    return new ApiError(401, context === 'login' ? MESSAGES.loginFailed : MESSAGES.sessionExpired, undefined, detail);
  }
  if (status === 403) {
    return new ApiError(403, context === 'order' ? MESSAGES.orderingClosed : MESSAGES.forbidden, undefined, detail);
  }
  if (status === 404) return new ApiError(404, MESSAGES.notFound, undefined, detail);
  if (status === 409) {
    if (context === 'status') return new ApiError(409, MESSAGES.badStatus, undefined, detail);
    if (context === 'product' || /slug/i.test(text)) return new ApiError(409, MESSAGES.slugTaken, 'slug', detail);
    if (context === 'order' || /stock/i.test(text)) return new ApiError(409, MESSAGES.outOfStock, undefined, detail);
    return new ApiError(409, MESSAGES.generic, undefined, detail);
  }
  if (status === 422) {
    // Some backend 422s are plain strings (service checks, PATCH validation) rather than field lists.
    if (/Unknown product/i.test(text)) return new ApiError(422, MESSAGES.productGone, 'items', detail);
    const field = firstField(detail)
      ?? (/wilaya/i.test(text) ? 'wilaya_code'
        : /compare_price/i.test(text) || /compare_price/i.test(JSON.stringify(detail ?? '')) ? 'compare_price'
        : /units per product/i.test(text) ? 'items'
        : undefined);
    return new ApiError(422, (field && FIELD_MESSAGES[field]) || MESSAGES.invalid, field, detail);
  }
  if (status === 429) {
    const message = context === 'order' ? MESSAGES.tooManyOrders : context === 'login' ? MESSAGES.tooManyLogins : MESSAGES.tooMany;
    return new ApiError(429, message, undefined, detail);
  }
  if (status >= 500) return new ApiError(status, MESSAGES.server, undefined, detail);
  return new ApiError(status, MESSAGES.generic, undefined, detail);
}

/** No answer (offline, timeout). For an order we can't know whether it was created, so never invite a resubmit. */
export function networkError(cause?: unknown, context: ErrorContext = 'public', method = 'GET'): ApiError {
  const maybeSent = context === 'order' && method !== 'GET';
  return new ApiError(0, maybeSent ? MESSAGES.orderMaybeSent : MESSAGES.network, undefined, cause);
}
