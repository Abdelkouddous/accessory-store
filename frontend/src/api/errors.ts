// API errors → one ApiError type with an Arabic message the UI can show as-is.
// The raw `detail` is kept for logging and never shown to customers.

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

export const MESSAGES = {
  network: 'تعذّر الاتصال بالخادم، تحقق من الإنترنت وأعد المحاولة',
  orderMaybeSent: 'لم يصلنا رد من الخادم، وربما سُجّل طلبك. لا تُعد الإرسال الآن: سنتصل بك لتأكيده، أو تواصل معنا عبر واتساب.',
  loginFailed: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
  sessionExpired: 'انتهت الجلسة، الرجاء تسجيل الدخول من جديد',
  orderingClosed: 'الطلب عبر الموقع مغلق حالياً، يمكنك الطلب عبر واتساب',
  forbidden: 'ليست لديك صلاحية للقيام بهذه العملية',
  notFound: 'العنصر غير موجود (ربما تم حذفه)',
  outOfStock: 'أحد المنتجات لم يعد متوفراً',
  productGone: 'أحد المنتجات لم يعد موجوداً في المتجر، يرجى تحديث الصفحة',
  badStatus: 'لا يمكن تغيير حالة هذا الطلب بهذه الطريقة',
  slugTaken: 'الرابط المختصر (slug) مستخدم من قبل',
  invalid: 'بعض البيانات غير صحيحة، يرجى المراجعة',
  tooManyOrders: 'وصلنا عدد كبير من الطلبات من هذا الرقم أو الاتصال، ولم يُسجَّل هذا الطلب. أعد المحاولة لاحقاً.',
  tooManyLogins: 'محاولات دخول كثيرة، انتظر 15 دقيقة ثم أعد المحاولة',
  tooMany: 'طلبات كثيرة، انتظر قليلاً ثم أعد المحاولة',
  server: 'حدث خطأ في الخادم، أعد المحاولة بعد قليل',
  generic: 'حدث خطأ غير متوقع، أعد المحاولة',
} as const;

export const FIELD_MESSAGES: Record<string, string> = {
  customer_phone: 'رقم الهاتف غير صحيح (مثال: 0550 12 34 56)',
  customer_name: 'الاسم قصير جداً',
  commune: 'يرجى إدخال البلدية',
  wilaya_code: 'التوصيل غير متاح لهذه الولاية',
  items: 'السلة فارغة أو الكمية غير صحيحة (20 قطعة كحد أقصى لكل منتج)',
  quantity: 'الكمية غير صحيحة (من 1 إلى 20)',
  images: 'رابط الصورة غير صالح',
  compare_price: 'السعر القديم يجب أن يكون أكبر من السعر',
  price: 'السعر غير صحيح',
  slug: 'الرابط المختصر يجب أن يحتوي على حروف لاتينية صغيرة وأرقام وشرطات فقط',
  email: 'البريد الإلكتروني غير صحيح',
  whatsapp_number: 'رقم واتساب غير صحيح',
};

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
