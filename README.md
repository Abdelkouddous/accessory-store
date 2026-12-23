![Accessory Store: Arabic cash-on-delivery storefront and admin dashboard on a FastAPI + PostgreSQL API](docs/cover.png)

# Accessory Store

An Algerian phone-accessories shop with cash-on-delivery: a React storefront and admin dashboard (Arabic, right-to-left) and a FastAPI + PostgreSQL API with delivery pricing for all 69 wilayas.

| Folder | What | Details |
|---|---|---|
| [`backend/`](backend/) | FastAPI API, PostgreSQL, Alembic, pytest, Scalar docs at `/docs` | [backend/README.md](backend/README.md) |
| [`frontend/`](frontend/) | Vite + React 19 + TypeScript + Tailwind storefront and admin dashboard | [frontend/README.md](frontend/README.md) |
| [`docs/`](docs/) | ADRs, the shared API contract (`openapi.json`), design briefs, portfolio material | [docs/adr/](docs/adr/) |

> **Status:** the storefront and the admin dashboard (`#admin`) run on the API: real cash-on-delivery orders, server-side prices, admin login with email + password. See [ADR-0003](docs/adr/0003-connect-storefront-to-api.md).

## Screenshots

Real screens from the running app (sample data from the seed).

| Checkout (mobile) | Order confirmed | Admin: orders |
|---|---|---|
| <img src="docs/screenshots/m-checkout.webp" width="230" alt="Mobile checkout with delivery fee and estimated total"> | <img src="docs/screenshots/m-success.webp" width="230" alt="Order confirmation with the server's total"> | <img src="docs/screenshots/admin-orders.webp" width="420" alt="Admin dashboard: stats and orders with allowed status actions"> |

More: [storefront (desktop)](docs/screenshots/store-desktop.webp) · [admin products](docs/screenshots/admin-products.webp) · [delivery prices](docs/screenshots/admin-shipping.webp) · [API docs (Scalar)](docs/screenshots/scalar.png) · [portfolio frames](docs/portfolio/)

## Quick start

Everything in Docker:

```bash
docker compose up --build
```

- Storefront: http://localhost:3000
- API reference (Scalar): http://localhost:8000/docs
- Demo admin for the API (local only): `admin@example.com` / `change-me-please`

Without Docker for the apps (Postgres still runs in Docker):

```bash
make install      # backend venv + frontend packages
make db migrate seed
make run          # API on :8000
make web          # storefront on :3000 (another terminal)
```

## Checks

```bash
make test         # backend: pytest on real Postgres (51 tests), contract + migration-drift checks
make web-check    # frontend: TypeScript type check + production build
```

CI (`.github/workflows/ci.yml`) runs both as separate jobs, `backend` and `frontend`, on every push and pull request.

## Deploy

`render.yaml` creates a Postgres database, the API as a Docker web service, and the storefront as a static site. After the first deploy, set `CORS_ORIGINS` on the API to the storefront URL and `VITE_API_URL` on the storefront to the API URL. `VITE_API_URL` is baked in at build time, so trigger a manual deploy of `accessory-store-web` after setting it.

### Portfolio demo (Firebase Hosting, free)

A public demo that needs no backend: the same UI on an in-browser copy of the API, with sample data kept in the visitor's browser. It is clearly labelled, sends no orders and blocks WhatsApp. Why: [ADR-0004](docs/adr/0004-firebase-portfolio-demo.md).

```bash
npm --prefix frontend ci
npm install -g firebase-tools
firebase login
firebase projects:create <project-id>            # once; ids are unique across Firebase
firebase deploy --only hosting --project <project-id>
```

The deploy command builds the demo first and publishes it at `https://<project-id>.web.app`. Demo admin: `demo@example.com` / `demo1234` at `/#admin`. The real store never uses this mode.

## Working with Claude Code

`CLAUDE.md` holds the rules for both apps, and `.claude/agents/` has six agents (architect, reviewer, test writer, migration guard, API contract keeper, UI/UX designer). Decisions are recorded in [`docs/adr/`](docs/adr/).
