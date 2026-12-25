# CLAUDE.md — Accessory Store (monorepo)

Algerian phone-accessories shop (cash on delivery, 69 wilayas): `backend/` is the FastAPI + PostgreSQL API, `frontend/` the React storefront and admin dashboard (Arabic, RTL), `docs/` is shared (ADRs, `docs/openapi.json` contract).
The storefront and the admin dashboard both run on the API (ADR-0003; layout in ADR-0002). The admin signs in with email + password (JWT in `sessionStorage`, 8 h).

## Backend stack
Python 3.13 · FastAPI · SQLAlchemy 2 (sync, psycopg 3) · Alembic · Pydantic v2 · PostgreSQL 16 · PyJWT + bcrypt · Scalar docs at `/docs`.

## Commands
From the repo root (the root Makefile delegates to `backend/` and `frontend/`):
```bash
make install          # backend/.venv + frontend node_modules
make db               # Postgres in Docker (:5432)
make migrate seed     # alembic upgrade head + seed (with demo orders)
make run              # API → http://localhost:8000/docs
make web              # storefront → http://localhost:3000
make test             # backend pytest on a real Postgres test DB (needs `make db`)
make web-check        # frontend: tsc --noEmit + vite build
docker compose up --build   # db + api + web
```
Backend-only commands run **from `backend/`** (alembic.ini, .env and the venv live there):
```bash
cd backend
.venv/bin/alembic revision --autogenerate -m "..."   # after any model change, then READ the file
.venv/bin/python scripts/export_openapi.py           # refresh ../docs/openapi.json after any API change
```

## Backend layout (modular monolith)
`backend/app/modules/<module>/{models,schemas,router,service}.py` for catalog, shipping, orders, shop, auth.
`backend/app/core/` has settings, DB session and security. `backend/app/models.py` imports every model (needed by Alembic).
Modules use other modules only through their `models` or `service`, never through another module's `router`.

## Non-negotiable business rules
1. **Prices come from the database, never from the client.** Orders accept product ids + quantities only; unit price comes from `products`, fee from `wilayas`. Keep the `total_amount = subtotal + shipping_fee` DB constraint.
2. **Order lines are snapshots** (title, unit_price, image). Never join back to `products` to show an old order.
3. **Status flow** is `ALLOWED_TRANSITIONS` in `orders/service.py`: pending → shipped → completed; pending|shipped → cancelled. Change it only through an ADR.
4. **Money is whole DZD in `int`.** No floats.
5. **Every `/api/v1/admin/*` route depends on `AdminDep`.** Public routes never return customer phone/address except `POST /orders` to the person who placed it.
6. **Validate before mutating**: a rejected request must leave nothing half-applied in the session.
7. **Schema changes only through Alembic.** Every model change ships with a migration that also downgrades; `alembic check` must report no drift.

## Frontend (`frontend/`)
Vite 6 · React 19 · TypeScript · Tailwind 4 · `motion` · `lucide-react`. Node 22 (`.nvmrc`), `package-lock.json` committed (use `npm ci`).
- **The store opens in Arabic (RTL)**, the portfolio demo in English. Numbers and phone numbers stay LTR; money goes through `formatDzd`.
- **No hard-coded UI text.** Every text is in `src/i18n/<lang>.ts` (ADR-0007): add the key to `ar.ts`, then to every other language, or the type check fails. Use logical classes (`text-start`, `ms-`, `end-3`), not left/right.
- **The frontend never computes or sends prices or totals as truth.** It shows the server's numbers (`POST /orders` response, `/shipping/quote`).
- API base URL comes from `VITE_API_URL`. **No secrets in `VITE_*`**: they are bundled into public JS. Admin auth = JWT from `POST /api/v1/auth/login`, never a PIN.
- Types must match `docs/openapi.json` (API uses snake_case; map at the API-client boundary, don't rename API fields).
- All API calls go through `frontend/src/api/` (`endpoints.ts`); types come from `npm run gen:api` (never edit `schema.d.ts`). POST/PATCH/DELETE are never retried.
- `src/demo/` is the public portfolio demo (`npm run build:demo`, ADR-0004): an in-browser copy of the API. Change it when an API rule changes; never import it outside `main.tsx`'s demo branch.
- Check before finishing: `npm --prefix frontend run lint && npm --prefix frontend test && npm --prefix frontend run build`.

## Conventions
- Pydantic schemas: `XCreate` / `XUpdate` (all optional, `exclude_unset`) / `XOut` (`from_attributes`). Responses always use `response_model`.
- Errors: `HTTPException` with 404 missing, 409 conflict/state, 422 validation, 401 auth, 403 closed. Same message for "wrong id" and "wrong owner" cases.
- Backend tests: `backend/tests/`, real Postgres, `client` / `admin_headers` / `order_payload` fixtures, one rolled-back transaction per test. New endpoint ⇒ happy path + each error code + auth test.
- Commits: Conventional Commits (`feat(orders): ...`), small and focused. Work on a branch; `main` is protected by review.
- Architecture decisions go in `docs/adr/NNNN-title.md` (template `0000`).

## Never
- Commit `.env*` (except `.env.example`), real secrets, or customer data.
- Weaken a test or a DB constraint to make something pass.
- Push, deploy or change GitHub/Render settings without the user asking.
- Edit an applied migration; add a new one.

## Agents (`.claude/agents/`)
| Agent | Use it for | Can edit |
|---|---|---|
| `software-architect` | Design before building a feature; writes an ADR | `docs/adr/` only |
| `code-reviewer` | Review a diff against the rules above | nothing |
| `test-writer` | Add or extend pytest coverage | `backend/tests/` only |
| `migration-guard` | After model or migration changes | nothing (uses a scratch DB) |
| `api-contract-keeper` | After API changes; keeps `docs/openapi.json` and frontend types in sync | `docs/openapi.json` via script |
| `ui-ux-designer` | Figma screens and flows from the API contract; Upwork portfolio entries (previews only) | `docs/design/` + Figma files |

Typical flow for a feature: **architect → (implement) → test-writer → migration-guard (if models changed) → api-contract-keeper (if API changed) → code-reviewer.**
Upwork: agents only create previews; confirming, uploading or publishing always asks the user first.
A Stop hook (`.claude/hooks/verify.sh`) runs the backend test suite when backend files changed and blocks finishing while it fails. Frontend checks run in CI (`frontend` job).
