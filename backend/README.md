# Accessory Store API (`backend/`)

> Part of the accessory-store monorepo. Commands below run from `backend/`; `docker compose` commands run from the repo root.

FastAPI + PostgreSQL backend for the **Phone Accessories Store & Dashboard** (an Algerian phone-accessories shop with cash-on-delivery orders). It replaces the storefront's `localStorage` data and its browser-side PIN with a real API: catalog, delivery prices for the **58 wilayas**, orders, and an admin API secured with JWT. Interactive docs are served by **Scalar**.

![Scalar API reference](../docs/scalar-overview.png)

## What it does

| Area | Public | Admin (Bearer token) |
|---|---|---|
| Catalog | List/search/filter products, get by id or slug, categories | Create, update, delete products |
| Shipping | 58 wilayas with home/desk prices, fee quote | Change prices, turn delivery on/off per wilaya |
| Orders | Place a cash-on-delivery order, track it with number + phone | List/search/filter, view, change status, dashboard stats |
| Shop | Store name, WhatsApp number, currency, ordering switches | Update settings |

**Business rules enforced by the server**
- **Prices are never trusted from the client.** An order sends product ids and quantities; unit prices come from the catalog and the delivery fee from the wilaya table. `total = subtotal + shipping_fee` is also a database constraint.
- **Order lines are snapshots.** Title, unit price and image are copied into the order, so editing or deleting a product never changes past orders.
- **Status flow:** `pending → shipped → completed`, and `pending | shipped → cancelled`. Completed and cancelled are final; anything else returns `409`.
- **Algerian mobile numbers** (`05/06/07…`) are normalised: `+213 550 12 34 56`, `00213…` and `0550-12-34-56` all become `0550123456`.
- **Tracking needs the order number and the phone number**, and returns the same `404` for either mistake so orders can't be enumerated.
- Out-of-stock products, unavailable wilayas and "online ordering closed" are rejected with clear errors.

## Quick start

### Docker (API + Postgres)

```bash
docker compose up --build
```

- API reference (Scalar): http://localhost:8000/docs
- Health: http://localhost:8000/health
- On start the container runs migrations, seeds the 58 wilayas, the shop settings, 4 products and the admin account, plus 4 demo orders.

**Demo admin (local only):** `admin@example.com` / `change-me-please`. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` to change them.

### Local Python

```bash
make install            # venv + dependencies
make db                 # Postgres in Docker on :5432
cp .env.example .env
make migrate seed       # schema + reference data + demo orders
make run                # http://localhost:8000/docs
```

## Testing with Scalar

1. Open `/docs`. Public endpoints can be called straight away with **Test Request**.
2. Run **Auth → Admin login** with the demo credentials and copy `access_token`.
3. In **Authentication**, choose *Bearer* and paste the token. With `persist_auth`, it's remembered while you test.
4. Try **Orders → Place an order**: send a `price` or `total_amount` field and see that it's ignored.

## Automated tests

```bash
make db && make test    # 48 tests against a real Postgres database
```

- The test database (`accessory_store_test`) is created automatically, migrated **down and up** with Alembic, and every test runs inside a transaction that is rolled back.
- Covered: pricing, duplicate-line merging, phone formats, validation errors, stock, wilaya availability, tracking, JWT (missing, invalid, expired), product CRUD, status transitions, search and filters, stats, history after product deletion.
- CI (`.github/workflows/ci.yml`) runs `alembic check` (models vs migrations), the tests and a Docker build on every push and PR.

## Architecture

```mermaid
flowchart LR
  Store["Storefront & admin dashboard<br/>(React, separate repo)"] -- "HTTPS JSON /api/v1" --> API
  subgraph API["FastAPI app (modular monolith)"]
    direction TB
    C[catalog] --- S[shipping]
    O[orders<br/>pricing + status rules] --- SH[shop settings]
    A[auth<br/>JWT, bcrypt]
  end
  API -- "SQLAlchemy 2 + Alembic" --> DB[(PostgreSQL 16)]
  Dev((Developer / tester)) -- "/docs" --> Scalar[Scalar API reference] --> API
```

```
app/
├── main.py              # app, CORS, routers, /health, Scalar at /docs
├── core/                # settings, DB session, password + JWT helpers
├── modules/
│   ├── catalog/         # products
│   ├── shipping/        # wilayas + delivery fees
│   ├── orders/          # order model, pricing + status rules (service.py)
│   ├── shop/            # store settings (single row)
│   └── auth/            # admin users, login, require_admin dependency
├── seed.py              # idempotent seed (python -m app.seed [--demo])
└── seed_data/           # products + wilayas exported from the storefront
alembic/                 # migrations
tests/                   # pytest suite (real Postgres)
```

Each module owns its models, schemas and routes. Modules talk to each other only through their models and services, so one can later be split out if needed.

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | local Postgres | `postgres://` and `postgresql://` are accepted too |
| `JWT_SECRET` | dev value | ≥ 32 characters; **required in production** |
| `JWT_EXPIRE_MINUTES` | `480` (8 h) | Admin token lifetime |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | demo values | First admin, created by the seed; password **required in production** |
| `CORS_ORIGINS` | `http://localhost:3000` | Storefront origin(s), comma-separated |
| `ENVIRONMENT` | `development` | `production` refuses to start with default secrets |
| `SEED_DEMO_ORDERS` | `false` (`true` in Compose) | Docker only: create demo orders on start |

## Deploy to Render

`render.yaml` creates a Postgres database and a Docker web service with `/health` as the health check and a generated `JWT_SECRET`. In Render: **New → Blueprint**, pick the repo, then set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `CORS_ORIGINS` when asked. On the free plan the service sleeps when idle, and free databases are time-limited.

## Working with Claude Code

`CLAUDE.md` (repo root) holds the project rules. `.claude/agents/` has six subagents: software architect, code reviewer, test writer, migration guard, API contract keeper and UI/UX designer. `.claude/settings.json` adds guarded permissions and a Stop hook that runs the tests before Claude finishes a change. Decisions are recorded in `docs/adr/`. The API contract is committed as `../docs/openapi.json` and checked by `tests/test_contract.py`.

## Not done yet

- The storefront still reads `localStorage`; wiring it to this API is the next step.
- No rate limiting on `POST /orders` (add at the proxy or with a middleware before going public).
- No image upload: products store image URLs.
- Single admin role; no customer accounts (cash-on-delivery shops usually don't need them).
