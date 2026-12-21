# Accessory Store

An Algerian phone-accessories shop with cash-on-delivery: a React storefront and admin dashboard (Arabic, right-to-left) and a FastAPI + PostgreSQL API with delivery pricing for all 58 wilayas.

| Folder | What | Details |
|---|---|---|
| [`backend/`](backend/) | FastAPI API, PostgreSQL, Alembic, pytest, Scalar docs at `/docs` | [backend/README.md](backend/README.md) |
| [`frontend/`](frontend/) | Vite + React 19 + TypeScript + Tailwind storefront and admin dashboard | [frontend/README.md](frontend/README.md) |
| [`docs/`](docs/) | ADRs, the shared API contract (`openapi.json`), design briefs, portfolio material | [docs/adr/](docs/adr/) |

> **Status:** the storefront still keeps its data in `localStorage` and uses a PIN for the admin. Connecting it to the API (and replacing the PIN with a real login) is the next step. See [ADR-0002](docs/adr/0002-monorepo-layout.md).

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

## Working with Claude Code

`CLAUDE.md` holds the rules for both apps, and `.claude/agents/` has six agents (architect, reviewer, test writer, migration guard, API contract keeper, UI/UX designer). Decisions are recorded in [`docs/adr/`](docs/adr/).
