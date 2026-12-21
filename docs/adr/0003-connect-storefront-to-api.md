# ADR-0003: Connect the storefront and admin dashboard to the API

- **Status:** Proposed
- **Date:** 2026-12-21
- **Deciders:** project owner (Proposed, open questions at the end)

## Context
ADR-0002 moved the storefront into `frontend/`. It still runs entirely in the browser:

- `frontend/src/App.tsx` keeps `products`, `orders`, `config` and `wilayas` in React state. It loads them from `localStorage` (`dz_shop_*`) or from hard-coded defaults (`DEFAULT_PRODUCTS`, `ALGERIAN_WILAYAS`, and three fake orders `DEFAULT_ORDERS` that include customer phones) and writes them back on every change. It passes 11 callbacks to the two pages: `onAddProduct`, `onUpdateProduct`, `onDeleteProduct`, `onUpdateOrderStatus`, `onDeleteOrder`, `onUpdateWilayaShipping`, `onUpdateConfig`, `onRestoreDefaults`, `onImportAllData`, `onExportAllData` (to `AdminDashboard`) and `onPlaceOrder` (to `LandingPage`).
- `LandingPage.tsx` computes money on the client. `shippingFee` comes from the local wilaya table, `totalAmount = price * qty + shippingFee` (l. 65-74), and the order id is `ORD-${Date.now()...}-${Math.random()}` (l. 108). The success modal and the WhatsApp message show those client numbers. This breaks CLAUDE.md rule 1 and the Frontend rule "never computes ... prices or totals as truth".
- `AdminDashboard.tsx` logs in with `pinInput === config.pinCode || pinInput === '0000'` (l. 102), so anyone who types `0000` gets in. Today that only exposes the visitor's own `localStorage`. Once the dashboard shows real orders, the PIN would expose customer names, phones and addresses (rule 5). The status `<select>` offers all four statuses for every order (l. 518-527). There is a delete-order button (l. 529-539), dashboard money totals are summed on the client (l. 80-97), and there is a backup/import/restore block (l. 928-992).
- `allowWhatsAppOrder` / `allowDashboardOrder` exist in `ShopConfig`, but **no component reads them**. The only WhatsApp ordering is the "confirm via WhatsApp" button shown after an order has been placed.
- `frontend/index.html` still has `<title>My Google AI Studio App</title>` and `lang="en"`. `vite.config.ts` still has the AI Studio `DISABLE_HMR` block (with a mis-encoded `â` in a comment).

What the API offers (`docs/openapi.json`, `backend/app/modules/*/router.py`):

| Need | Endpoint | Notes |
|---|---|---|
| Store settings | `GET /api/v1/shop` | `store_name, whatsapp_number, currency, allow_whatsapp_order, allow_dashboard_order`, no PIN |
| Catalog | `GET /api/v1/products?limit≤100&offset&category&in_stock&q` → `{items,total,limit,offset}`, `GET /categories`, `GET /products/{id_or_slug}` | `id` is a UUID. Seed slugs are the old ids (`prod-1` …, `backend/app/seed.py:59`) |
| Wilayas | `GET /api/v1/shipping/wilayas?available_only=` | `code, name_ar, name_fr, home_price, desk_price, available` |
| Fee | `GET /api/v1/shipping/quote?wilaya_code&shipping_type` | same numbers as the wilaya list |
| Place order | `POST /api/v1/orders` | sends ids + quantities only. Returns `OrderOut` with `number, subtotal, shipping_fee, total_amount, wilaya_name, items[].unit_price/line_total`. 403 if `allow_dashboard_order` is false, 422 for an unavailable wilaya, unknown product or bad phone, 409 for out of stock |
| Admin login | `POST /api/v1/auth/login` → `{access_token, token_type, expires_in}` (12 h default), `GET /auth/me` | stateless JWT, no refresh, no revoke |
| Admin orders | `GET /admin/orders?status&wilaya_code&q&limit≤100&offset`, `GET /admin/orders/{id}`, `PATCH /admin/orders/{id}/status` | 409 for a transition not in `ALLOWED_TRANSITIONS`. **No delete** |
| Admin stats | `GET /admin/stats` | revenue and counts computed by the server |
| Admin products | `POST /admin/products` (needs `slug`, `images: HttpUrl[]`), `PATCH /admin/products/{uuid}`, `DELETE` | 409 for a duplicate slug, 422 if `compare_price <= price` |
| Admin shipping / shop | `PATCH /admin/shipping/wilayas/{code}`, `PATCH /admin/shop` | `whatsapp_number` must match `^\+?[0-9]{8,15}$` |

CORS (`backend/app/main.py`) already allows the origins in `CORS_ORIGINS`, the methods `GET/POST/PATCH/DELETE`, the headers `Authorization, Content-Type`, and `allow_credentials=False` (bearer, no cookies). This is everything the UI needs.

Constraints: CLAUDE.md business rules 1-5, the Frontend section (`VITE_API_URL`, no secrets in `VITE_*`, snake_case mapped at the client boundary, RTL Arabic, `2 400 دج`), the API runs on Render's free tier (it sleeps when idle, and the first request can take about 30-60 s), and the app is about 2.5k lines.

High risk: this work touches **money display, order placement, order status, admin auth and customer data**. Each risk has a test listed below.

## Options considered

### 1. Types for the API client
1. **Hand-written TS interfaces** mirroring `openapi.json`. No dependency, but nothing fails when the API changes, which is the drift ADR-0002 was set up to prevent. Effort S now, recurring cost later.
2. **Generated with `openapi-typescript` (devDependency) from `../docs/openapi.json`, committed, CI drift check (chosen).** Types only, so nothing is added to the bundle. `docs/openapi.json` is already guaranteed current by `backend/tests/test_contract.py`, so `generate && git diff --exit-code` in the `frontend` job closes the loop: an API change that isn't regenerated fails CI, and one that breaks the UI fails `tsc`. Effort S.
3. **Full client generator** (`orval`, `openapi-generator`) or `openapi-fetch`. These add runtime code and a generated layer larger than the app's roughly 20 calls, and they still need a camelCase mapping. Rejected.

### 2. State
1. **Plain React state + two small hooks (chosen).** `useResource(fetcher)` returns `{data, error, loading, reload}`, and mutations update local state from the server's response or call `reload()`. There are 3 public resources and 5 admin ones, one user, no shared cache across screens, and no optimistic updates needed. Effort S-M.
2. **TanStack Query.** It gives caching, retries and invalidation, but adds a runtime dependency (~13 kB gz) and a new mental model for an app with two screens. Its default retry also needs care, because `POST /orders` must never be retried automatically. Rejected for now. Revisit if pages, pagination and refetch logic multiply (e.g. order tracking, a product page with routing).

### 3. Admin token storage
1. **Memory only.** Best against XSS persistence, but every reload or new tab logs the admin out. With no refresh endpoint, that's painful on a phone.
2. **`sessionStorage` (chosen).** It survives reloads in the same tab and is cleared when the tab closes. An XSS bug could read it, but an XSS bug could equally call the API with an in-memory token while the page is open. The real defence is having no XSS: React escaping, no `dangerouslySetInnerHTML`, no third-party scripts, and product image URLs only ever used in `<img src>`.
3. **`localStorage`.** It persists for up to 12 h across browser restarts on shared devices. Rejected.
4. **httpOnly cookie.** Needs backend changes (cookie issuance, CSRF, `allow_credentials`) and is cross-site between the two Render domains. Rejected as out of scope. A future ADR can revisit if the threat model changes.

### 4. PR slicing
1. **One PR.** Simplest to coordinate, but a roughly 2k-line diff mixing tooling, money and auth is hard to review. Rejected.
2. **Three PRs (chosen)** (A foundation, B storefront, C admin), with an interim admin notice so `main` is never half-connected. See Decision 8.
3. **Admin first, storefront second.** Real admin auth would then show localStorage data, and new orders would land in the API where the old storefront can't see them. Rejected.

## Decision
We connect the frontend to the existing API **without backend changes**. We use a typed client generated from `docs/openapi.json`, plain React state, `sessionStorage` JWTs, and ship it in three PRs.

### 1. API client layer: `frontend/src/api/`
- `schema.d.ts`: generated by `openapi-typescript ../docs/openapi.json -o src/api/schema.d.ts` (npm script `gen:api`). It's committed and never hand-edited.
- `http.ts`: a single `request<T>(method, path, {query, body, auth})`.
  - Base URL is `import.meta.env.VITE_API_URL` with a trailing `/` stripped, plus `/api/v1`. If the variable is missing in a production build, `http.ts` throws on the first request; PR B calls `getBaseUrl()` from `main.tsx` so a misconfigured build fails at startup, and the Render build must set `VITE_API_URL`.
  - Uses `fetch` with JSON and an `AbortController` timeout: 70 s until the server has answered once (cold start), 20 s after that. The timeout covers reading the body too. Worst case for a GET with its one retry: about 90 s before an error shows.
  - Adds `Authorization: Bearer` only when `auth: true`. The token is never put in a URL, query string or log.
  - GET requests are retried once on a network error or 502/503/504. **POST/PATCH/DELETE are never retried**, because a duplicate `POST /orders` creates a second COD order.
- `errors.ts`: `ApiError {status, field?, message (Arabic), detail (raw)}` (no separate `code`: `status` + `field` are enough for the UI). FastAPI returns `detail` as a string (`HTTPException`) or as a list of `{loc, msg}` (validation). Both are parsed. Arabic messages are chosen by status and context:

  | Status | Context | Arabic message |
  |---|---|---|
  | network/timeout | any | تعذّر الاتصال بالخادم، تحقق من الإنترنت وأعد المحاولة |
  | 401 | login | البريد الإلكتروني أو كلمة المرور غير صحيحة |
  | 401 | other admin calls | انتهت الجلسة، الرجاء تسجيل الدخول من جديد (and trigger logout, §4) |
  | 403 | `POST /orders` | الطلب عبر الموقع مغلق حالياً، يمكنك الطلب عبر واتساب |
  | 404 | any | العنصر غير موجود (ربما تم حذفه) |
  | 409 | order | أحد المنتجات لم يعد متوفراً |
  | 409 | status | لا يمكن تغيير حالة هذا الطلب بهذه الطريقة (then reload the order) |
  | 409 | product create | الرابط المختصر (slug) مستخدم من قبل |
  | 422 | field in `loc` | per field: `customer_phone` → رقم الهاتف غير صحيح (مثال: 0550 12 34 56), `wilaya_code` → التوصيل غير متاح لهذه الولاية, `images` → رابط الصورة غير صالح, `compare_price` → السعر القديم يجب أن يكون أكبر من السعر, `slug` → … |
  | 5xx | any | حدث خطأ في الخادم، أعد المحاولة بعد قليل |

  Unknown cases fall back to a generic Arabic message. The raw `detail` is kept on the error but never shown; only 5xx bodies and non-JSON responses are logged with `console.error`, so customer data in 4xx validation errors doesn't end up in logs. A 2xx response that isn't JSON (e.g. `VITE_API_URL` pointing at the static site) becomes an `ApiError` too.
- `mappers.ts`: pure functions `toProduct`, `toWilaya`, `toShop`, `toOrder` and `fromProductForm`. This is the **only** place snake_case meets camelCase. UI types live in `src/types.ts`, rewritten in PR C (§3). API field names are never renamed in requests.
- `endpoints.ts`: one function per call (`getShop`, `listProducts`, `listWilayas`, `placeOrder`, `login`, `me`, `listOrders`, `getStats`, `setOrderStatus`, `createProduct`, `updateProduct`, `deleteProduct`, `updateWilaya`, `updateShop`). They're typed against `schema.d.ts` `paths[...]`, so a contract change breaks `tsc`.
- `format.ts`: `formatDzd(n)` → `2 400 دج` (CLAUDE.md), wrapped in an LTR span for numbers.

### 2. State
- `App.tsx` drops every `localStorage` read and write, along with `DEFAULT_CONFIG`, `DEFAULT_ORDERS` and the `data/defaultProducts.ts` / `data/wilayas.ts` imports. Those two files are deleted in PR C, when nothing imports them any more.
- The store view loads `getShop()`, `listProducts({limit: 100})` and `listWilayas()` in parallel through `useResource`. The seed has 4 products. If `total > 100`, a "عرض المزيد" button fetches the next offset.
- The admin view loads data only after login: `getStats()`, `listOrders({status, q, limit: 50, offset})` (filtering and search move server-side, `q` debounced 300 ms, "load more" by offset), products (`limit=100`), `listWilayas({available_only: false})` and `getShop()`. The admin dashboard is loaded with `React.lazy`, so the store bundle doesn't carry it.
- Mutations replace the item from the response (`PATCH` returns the updated row) and reload `getStats()` after a status change.
- **Loading and cold start:** skeleton cards and the store name placeholder. If the first request isn't back after 4 s, a banner shows "الخادم يستيقظ، قد يستغرق ذلك حتى دقيقة…". On failure, an error panel offers "إعادة المحاولة" (`reload`). The submit button is disabled while an order is in flight. No data is ever served from `localStorage`.
- **Old local data:** in PR C, a one-time `localStorage.removeItem('dz_shop_*')` on boot. The keys may hold real customer data on the owner's browser (open question 1).

### 3. Model mismatches

| Frontend today (`types.ts`) | API | Resolution |
|---|---|---|
| `Product.id` `"prod-1"` / new ids `prod-${Date.now()}` | `id: uuid`, `slug` | `id` = UUID, used for admin `PATCH/DELETE` and in `POST /orders` items. Add `slug` (shown in admin, required on create, read-only after because `ProductUpdate` has no slug). The admin form gets a Latin `slug` input validated with `^[a-z0-9]+(?:-[a-z0-9]+)*$`, because Arabic titles can't be slugified reliably |
| `comparePrice?: number`, `inStock`, `images: string[]` | `compare_price: int \| null`, `in_stock`, `images` (HttpUrl on input) | Map `null` ↔ `undefined`. The form sends `compare_price: null` when empty or 0. Editing image #1 sends `[new, ...rest]` so extra images aren't lost. `PATCH` sends only changed fields |
| — | `created_at`, `updated_at` | add (`createdAt`, `updatedAt`) |
| `Order.id` `ORD-…` generated client-side | `id: uuid` + `number` (`ORD-YYMMDD-XXXXX`) | show `number`, use `id` for `PATCH`. The client never creates an id |
| `Order.wilaya: "16 - …"` | `wilaya_code` + `wilaya_name` (`"16 - الجزائر العاصمة"`) | `wilayaCode` + `wilayaName`. Display `wilayaName`. The admin filter uses `wilaya_code` |
| `OrderItem {productId, title, price, quantity, image?}` | `{product_id: uuid\|null, title, unit_price, quantity, line_total, image\|null}` | `{productId: string\|null, title, unitPrice, quantity, lineTotal, image?}`. `productId` is null once a product is deleted. Old orders render only from the snapshot (rule 2) |
| `shippingFee`, `totalAmount` computed client-side | `shipping_fee`, `subtotal`, `total_amount` | Read-only from the server. Add `subtotal`. `notes: string \| null` |
| `ShopConfig.pinCode` | — | **Dropped**, together with the PIN field in settings and the `'0000'` fallback |
| `ShopConfig.allowWhatsAppOrder/allowDashboardOrder` (unused) | same, snake_case | Mapped and **used** (§5). The settings tab gets two toggles |
| `WilayaShipping {nameAr, nameFr, homePrice, deskPrice}` | `name_ar, name_fr, home_price, desk_price` | mapped 1:1 |
| `customerPhone` `replace(/\s+/g,'')`, length ≥ 9 | normalized server-side to `0[567]XXXXXXXX` | Client-side check mirrors `^0[567]\d{8}$` after stripping `+213`/spaces, for UX only. The server's 422 is authoritative |
| quantity `+` button unbounded | `1 ≤ quantity ≤ 20` | the `+` button caps at 20 |
| admin stats summed from `orders` | `GET /admin/stats` | use the server numbers (`revenue_completed`, `revenue_pending_cod`, counts). With pagination, client sums would also be wrong |

**Fee and total before and after submit (rule 1):**
- **Before submit**, the checkout shows the product's `price` (from the API) and the fee `home_price`/`desk_price` of the selected wilaya, both server numbers from the already loaded `listWilayas()`. The line "المجموع التقديري" is labelled as an estimate. We use the wilaya list rather than `/shipping/quote`: it's the same DB value, already in memory, and it avoids a request per radio change. `/shipping/quote` stays available for a future cart page.
- **Nothing price-related is sent**: the body is `{customer_name, customer_phone, wilaya_code, commune, shipping_type, items: [{product_id: <uuid>, quantity}], notes}`.
- **After submit**, the success modal and the WhatsApp message use **only the `POST /orders` response**: `number`, `wilaya_name`, `items[].title/unit_price/quantity`, `subtotal`, `shipping_fee`, `total_amount`. If the server's total differs from the estimate (e.g. the admin changed a price meanwhile), the server's value is shown with no special handling.

### 4. Admin auth
- The PIN screen becomes an email + password form → `login()`. On success, `{token, expiresAt = now + expires_in}` is stored in `sessionStorage` under `admin_session`, then `me()` is called to show the email.
- On boot with a stored session: if it has expired locally, clear it. Otherwise call `me()`. A 401 clears it and shows the login form.
- `useAdminSession()` exposes `{session, login, logout}`. Every `auth: true` request that gets a 401 calls `logout('expired')`, which clears storage, drops admin data from state and returns to the login form with "انتهت الجلسة". A timer also logs out at `expiresAt`.
- Logout ("خروج" button) clears `sessionStorage` and state. The JWT is stateless and stays valid until `exp`, which is accepted. The token lifetime is 8 hours (`JWT_EXPIRE_MINUTES=480`, owner decision).
- No token in URLs, logs or `VITE_*`. No credentials in the bundle. The admin account is created by `python -m app.seed` from `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- `#admin` hash routing stays. Before login, the admin UI renders nothing but the form and fetches no admin data.

### 5. Features the API doesn't support today
- **`onDeleteOrder`: dropped.** Orders are COD bookkeeping: `/admin/stats` revenue and order history depend on them, and "cancel" covers the real need. Adding `DELETE /admin/orders/{id}` would mean deleting customer data through an admin UI, a policy decision (retention, accidental deletion) that deserves its own ADR. The trash button is removed, and the status control offers "إلغاء" instead.
- **Backup import: dropped.** Importing JSON would bypass every server rule (prices, snapshots, statuses, slugs). **Export: dropped from this work.** Postgres is the source of truth and Render backs it up. A server-side CSV export of orders can come later via an ADR (open question 3). **Restore defaults (`onRestoreDefaults`): dropped.** It would wipe production data. The whole "backup and danger zone" card goes.
- **Status buttons:** `src/api/orderStatus.ts` holds `NEXT_STATUSES = {pending: ['shipped','cancelled'], shipped: ['completed','cancelled'], completed: [], cancelled: []}`, a copy of `ALLOWED_TRANSITIONS` (`backend/app/modules/orders/service.py`).
  - The `<select>` is replaced by buttons for the allowed next statuses only. Final statuses show a badge.
  - Cancelling asks for confirmation.
  - The server stays authoritative: on 409, show the message and reload that order.
  - A unit test pins the map. CLAUDE.md rule 3 already says a change needs an ADR, and that ADR must update both places.
- **WhatsApp ordering** (driven by `GET /shop`):

  | `allow_dashboard_order` | `allow_whatsapp_order` | Checkout behaviour |
  |---|---|---|
  | true | true | `POST /orders`. The success modal offers "تأكيد عبر واتساب" with the **server** order (number, total). This is today's flow, now with real numbers |
  | true | false | `POST /orders`, no WhatsApp button |
  | false | true | No API call (it would 403). The submit button becomes "إرسال الطلب عبر واتساب" and opens `api.whatsapp.com/send` with the form, product title, catalog price and wilaya fee, labelled "السعر التقديري، سيؤكده البائع". No order number. The shop owner enters the order manually |
  | false | false | Buy buttons are disabled with "الطلبات مغلقة حالياً". The header WhatsApp contact link stays |

  The pure WhatsApp path doesn't create an API order, because the API deliberately closes `POST /orders` in that mode. Creating orders there would need a backend change and would defeat the switch.
- **Product images:** URLs only, as today (one URL field, preview). No upload. `HttpUrl` validation errors map to "رابط الصورة غير صالح".
- **Categories:** keep the hard-coded Arabic label map in `LandingPage` and the admin select. Unknown category slugs from the API render as the raw slug.

### 6. Backend changes
**None.** CORS, every needed endpoint and auth already exist, and the admin wilaya table uses the public `GET /shipping/wilayas?available_only=false`. So test-writer and api-contract-keeper aren't involved. If any PR in this series ends up touching `backend/`, it needs pytest coverage (happy path + each error code + auth) and a refreshed `docs/openapi.json`, per CLAUDE.md.
- Flagged for a separate ADR, not blocking: **login has no rate limiting**. It's a public endpoint guarding customer data. Today the defences are bcrypt cost and a strong `ADMIN_PASSWORD`.

### 7. Testing
- **Vitest + jsdom + `@testing-library/react`** (devDependencies), configured in `vite.config.ts` (`test: {environment: 'jsdom'}`), script `"test": "vitest run"`, run in the CI `frontend` job after lint. Rejected: Jest, which needs a separate TS/ESM transform setup that Vitest gets from the existing Vite config. Testing Library is added in PR B, not A, because PR A only has pure functions.
- **PR A**, unit tests:
  - mappers, using fixtures copied from `openapi.json` examples and seed shapes: `null` ↔ `undefined`, `wilaya_name`, items
  - `errors.ts`: string `detail` versus list `detail`, each status/context → Arabic message
  - `http.ts`, with `fetch` stubbed: base URL, Bearer only when `auth`, timeout, GET retried once, **POST never retried**
  - `formatDzd`
  - `NEXT_STATUSES`
- **PR B**, component tests (stubbed `fetch`):
  - the checkout posts **no price fields**
  - the success modal shows `total_amount` from the response even when it differs from the estimate
  - 403/409/422 messages
  - the 4 WhatsApp-flag combinations
  - the cold-start banner after 4 s (fake timers)
- **PR C**, component tests:
  - the login stores the token in `sessionStorage` (never `localStorage`) and sends it as a header
  - a 401 on an admin call returns to the login form and clears storage
  - status buttons show only the allowed transitions
  - there is no delete-order button
  - the product form sends `slug` on create and only changed fields on edit
- **End-to-end smoke** (`@playwright/test`, devDependency, Chromium only). Rejected: Cypress (heavier, and needs its own runner app), and a manual checklist only (not repeatable). `frontend/e2e/smoke.spec.ts` runs against `docker compose up --build` (`npm run e2e`, `BASE_URL=http://localhost:3000`, admin credentials from env, defaulting to the `.env.example` values):
  1. Open the store, wait for the products, buy `prod-1` for wilaya 16 / home, and assert the success modal shows an `ORD-` number and the total `GET /products` + `GET /shipping/wilayas` imply (added in PR B).
  2. Open `#admin`, log in, find that order, click "تم الشحن", and assert the badge plus that only "تم التسليم"/"إلغاء" remain. Reload: still logged in. Click logout: the login form shows (added in PR C).

  Not in CI at first (it needs the compose stack). It's run locally before merging B and C, and the PR description pastes the result. A CI job with compose is a follow-up.

### 8. Scope and PR slicing
Each PR leaves `main` working. Branch names follow the PR.

- **PR A: `feat(frontend): typed API client and test setup`.** No user-visible behaviour change except the title and `lang`.
- **PR B: `feat(frontend): storefront reads and orders through the API`.** The store is fully on the API. Because orders now land in Postgres, the old localStorage admin would be misleading. So `#admin` renders an **interim notice** until PR C: "لوحة الإشراف قيد التحديث. استخدم ‎/docs‎ مؤقتاً", with a link to the API's Scalar docs, where the admin can log in and change statuses. `AdminDashboard.tsx` and the old `types.ts` stay in the tree, unimported, until PR C. The alternative is merging B and C back to back without a deploy in between (open question 2).
- **PR C: `feat(frontend): admin login and admin actions through the API`.** If the diff exceeds about 800 lines, split it into C1 (login + orders + stats) and C2 (products, shipping, settings), with the not-yet-migrated tabs showing the same interim notice.

### 9. Leftovers from the monorepo review (PR A)
- `frontend/index.html`: `<html lang="ar" dir="rtl">`, `<title>الفخامة لإكسسوارات الهواتف</title>` (the seeded store name; the app then sets `document.title` from `GET /shop`), and `<meta name="description">` in Arabic.
- `frontend/vite.config.ts`: remove the `DISABLE_HMR` / `watch` block (and the mis-encoded comment), and add the Vitest `test` section. Keep the `@` alias.

## Consequences
- **Positive:**
  - One source of truth (Postgres). Customers see server prices and fees, and orders get real numbers.
  - Customer data leaves the browser, and the admin needs real credentials.
  - Contract drift fails CI.
  - The frontend gets its first tests.
- **Trade-offs accepted:**
  - No admin order delete, no JSON backup, no restore.
  - The pre-submit total is labelled an estimate.
  - An admin JWT in `sessionStorage` is readable by XSS while the tab is open.
  - Logout doesn't revoke the token.
  - Between PR B and PR C, the admin uses `/docs`.
  - Product slugs must be typed in Latin.
  - Two new runtime-free dev toolchains (Vitest/Testing Library, Playwright) and one generator (`openapi-typescript`).
  - The status map is duplicated on the client (pinned by a test, authoritative on the server).
- **Risks and how they're tested:**

| Risk (area) | Check |
|---|---|
| Client sends or trusts prices (money, rule 1) | PR B component test asserts the request body has no `price/fee/total` keys and the modal shows `total_amount` from the response. Playwright step 1 compares with API data. code-reviewer checklist |
| Duplicate COD orders on slow cold start (orders) | `http.ts` test: POST is never retried. Component test: submit is disabled while pending |
| Admin reachable without credentials, token leaks (auth) | PR C tests: no admin request before login, token only in `sessionStorage` + `Authorization` header. `grep -rn "pinCode\|'0000'\|localStorage" frontend/src` must be empty except the one-time cleanup. `grep -rn "VITE_" frontend/src` shows only `VITE_API_URL` |
| 401 leaves stale customer data on screen (customer data) | PR C test: on 401, state is cleared and the login form shows |
| Wrong status buttons (order status, rule 3) | `NEXT_STATUSES` unit test plus a component test. Server 409 still enforced by `backend/tests` |
| Types drift from the API | CI `npm run gen:api && git diff --exit-code src/api/schema.d.ts`, then `tsc` |
| Old `localStorage` holds real customer data (customer data) | Open question 1 answered before PR C. The cleanup is covered by a test |
| CORS / env misconfigured on Render | Owner sets `VITE_API_URL` and `CORS_ORIGINS` (ADR-0002). Smoke test on the deployed preview by the owner. Nothing is deployed by Claude |

## Implementation plan

### PR A: foundation (`feat/frontend-api-client`)
1. `frontend/package.json`:
   - devDependencies `openapi-typescript`, `vitest`, `jsdom`
   - scripts `gen:api`, `test`
   - regenerate `package-lock.json` with `npm install`, then confirm `npm ci` works
2. `npm run gen:api` → `frontend/src/api/schema.d.ts` (committed).
3. Add `frontend/src/api/{http.ts, errors.ts, mappers.ts, endpoints.ts, format.ts, orderStatus.ts, useResource.ts}`. New camelCase types go in `frontend/src/api/types.ts` for now. The old `src/types.ts` stays for the admin until PR C.
4. `frontend/src/api/__tests__/*.test.ts`: the PR A tests from §7.
5. `frontend/index.html` and `frontend/vite.config.ts`, as in §9.
6. `.github/workflows/ci.yml` `frontend` job: after `npm ci`, add `npm run gen:api && git diff --exit-code src/api/schema.d.ts`, then `npm run test` after lint.
7. `frontend/README.md`: `gen:api` and `test`.
- Check: `npm --prefix frontend run lint && npm --prefix frontend run build && npm --prefix frontend test`, CI green, manual check that the store and `#admin` (PIN) behave as before.
- Risks: lockfile churn (review the `package-lock.json` diff for unexpected runtime deps), and the codegen output format changing with the tool version (pin an exact version).

### PR B: storefront on the API (`feat/storefront-api`)
1. `frontend/src/App.tsx`:
   - remove localStorage, the defaults and the `onPlaceOrder` state
   - load shop, products and wilayas via `useResource`
   - loading, cold-start and error UI
   - `#admin` renders `frontend/src/components/AdminInterimNotice.tsx`
2. `frontend/src/components/LandingPage.tsx`:
   - props become `{shop, products, wilayas, onReload}`
   - checkout labelled "تقديري" with values from the wilaya list
   - submit via `placeOrder` with the success modal from the response
   - `handleSendWhatsApp` takes `OrderOut`-mapped data
   - the WhatsApp-only path and the closed state (§5)
   - phone check `^0[567]\d{8}$`, quantity cap at 20
   - `formatDzd` everywhere
   - Arabic errors from `ApiError`
3. devDependency `@testing-library/react`. Add `frontend/src/components/__tests__/LandingPage.test.tsx` (the PR B tests from §7).
4. Add `@playwright/test` and `frontend/playwright.config.ts`, `frontend/e2e/smoke.spec.ts` step 1, script `e2e`. Add `e2e/`, `test-results/` and `playwright-report/` to `frontend/.gitignore`.
- Check: unit and component tests in CI, local `docker compose up --build` then `npm --prefix frontend run e2e`, manual run with the API stopped (error panel + retry) and with `allow_dashboard_order=false` set via `/docs` (WhatsApp-only path).
- Risks: money display (tested above), duplicate orders (no retry), and the admin unavailable until PR C (interim notice, owner informed).

### PR C: admin on the API (`feat/admin-api`)
1. `frontend/src/api/session.ts` + `useAdminSession` (sessionStorage, expiry timer, 401 → logout).
2. `frontend/src/components/AdminDashboard.tsx`:
   - email/password login form, logout button
   - stats from `getStats`
   - orders: server-side `status`/`q` filters, "load more", next-status buttons, no delete
   - products: UUID ids, `slug` on create, `PATCH` only changed fields
   - shipping: `updateWilaya`
   - settings: store name, WhatsApp number, and the two toggles. No PIN, no backup/restore card.
3. `frontend/src/App.tsx`:
   - lazy-load `AdminDashboard`
   - remove `AdminInterimNotice`
   - one-time `dz_shop_*` cleanup
4. Move the camelCase types from `src/api/types.ts` into `frontend/src/types.ts` (replacing the old ones). Delete `frontend/src/data/defaultProducts.ts`, `frontend/src/data/wilayas.ts` and `AdminInterimNotice.tsx`.
5. `frontend/src/components/__tests__/AdminDashboard.test.tsx` (the PR C tests from §7). Extend `e2e/smoke.spec.ts` with step 2.
6. Ask the owner to update CLAUDE.md line 4 ("Connecting them is the current work (ADR-0002)") so it points to this ADR. That's outside `docs/adr/`.
- Check: CI green, Playwright smoke, the greps from the risk table, and a manual check that a wrong password shows the Arabic error and that a token edited in `sessionStorage` leads back to login.
- Risks: auth and customer data (tested above), and the product form's `HttpUrl`/slug validation (422 mapping tests).

- **Migration needed:** no. No model changes.
- **API changes:** none. `docs/openapi.json` is unchanged. The frontend only consumes it.
- **Tests to add:** Vitest unit tests (PR A), Testing Library component tests (PR B, C) and the Playwright smoke (PR B, C), as listed in §7. No backend tests, because there is no backend change.

## Owner decisions (2026-12-21)
- **Order deletion and JSON backup import/export: dropped.** Cancel replaces delete; there is no import. No CSV export for now (would be its own ADR).
- **Old `localStorage` data is demo data only.** PR C clears the `dz_shop_*` keys on first load; no import script.
- **PR B and PR C are deployed together.** No interim "admin via `/docs`" period. B may merge first, but no deploy happens until C is merged.
- **Admin token lifetime: 8 hours** (`JWT_EXPIRE_MINUTES=480`), changed in PR C together with the login screen.

## Implementation notes (deviations from the plan)
- **Types:** the camelCase types stay in `frontend/src/api/types.ts`, the single source for the whole app; the old `src/types.ts` was deleted instead of being overwritten (avoids moving every import).
- **Admin UI:** rebuilt as small components in `frontend/src/components/admin/` (login, stats, orders, products, shipping, settings) rather than edited in the 1,184-line `AdminDashboard.tsx`, because almost every line depended on the old data flow.
- **Orders timeout:** after review of PR B, `POST /orders` always gets the 70 s timeout, a server idle for over 10 minutes counts as asleep again, and an order with no answer tells the customer it may already be registered (no resubmit).
- **Type checking:** `@types/react` was missing, so JSX wasn't type-checked; added together with `strictNullChecks` in PR B.

## Open questions (assumption if unanswered)
1. *(Answered above: demo data.)* Does the deployed storefront's `localStorage` hold **real** orders or products on the owner's browser? *Assumption: no, it's demo data. If yes, the owner exports it with the current backup button before PR B is deployed, and real orders are re-entered via `/docs`. This ADR doesn't automate any import.*
2. *(Answered above: deploy B and C together.)* Is the interim admin notice (admin via `/docs`) acceptable between PR B and PR C, or should B and C be deployed together? *Assumption: notice is acceptable. Render deploys stay the owner's call.*
3. *(Answered above: not now.)* Is an order export (CSV) wanted? *Assumption: not now. If yes, a backend endpoint `GET /admin/orders/export` via its own ADR.*
4. *(Answered above: 480 minutes.)* Should `JWT_EXPIRE_MINUTES` drop from 720 to e.g. 120 now that the token sits in a browser? *Decided: 480 minutes (8 h). Login rate limiting stays a separate backend ADR.*
5. Is a Latin `slug` input acceptable for the admin, or should the backend generate slugs (backend change + ADR)? *Assumption: input field, pre-filled with `product-<timestamp>` that the admin can edit.*
6. Should the "closed" state (both flags off) hide products or just disable buying? *Assumption: show the catalog, disable buying.*
