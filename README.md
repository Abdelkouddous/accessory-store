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
make test         # backend: pytest on real Postgres, contract + migration-drift checks
make web-check    # frontend: TypeScript type check + production build
```

CI (`.github/workflows/ci.yml`) runs both as separate jobs, `backend` and `frontend`, on every push and pull request.

## Languages

The store and the admin are available in Arabic, English and French, with a switcher in the header. The real store opens in Arabic and the portfolio demo in English; `?lang=en`, `?lang=fr` or `?lang=ar` in a link opens a given language. Product names and descriptions are shown as the shop wrote them. To add a language, see [ADR-0007](docs/adr/0007-ui-languages.md).

## Deploy

`render.yaml` creates the API (Docker) and the storefront (static site). The database is an outside Postgres, [Neon](https://neon.com) for example ([ADR-0006](docs/adr/0006-external-postgres.md)).

1. **Database:** create a Neon project in **AWS Europe (Frankfurt)**. Under *Connect*, turn **connection pooling off** and copy the string that starts with `postgresql://`.
2. **Render:** *New → Blueprint*, pick this repo, and fill in:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | the Neon string |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | your own; the API refuses to start with the default password |
   | `CORS_ORIGINS` | the storefront URL, without a final `/` |
   | `VITE_API_URL` | the API URL, without a final `/` |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | optional, see "Order alerts" |

3. **Check the URLs** Render really gave you. If they differ, correct `CORS_ORIGINS` and `VITE_API_URL`, then redeploy `accessory-store-web`: `VITE_API_URL` is baked in at build time.

Before real customers use it:

1. In the admin, replace the sample products, check the delivery prices, then save your own WhatsApp number and turn WhatsApp on. In production it starts **off**, because the seeded number is a placeholder.
2. **Back up the orders.** Neon's free plan can only go back a few hours. Run `pg_dump "<DATABASE_URL>" > backup.sql` regularly and keep the file private (it holds customer data), or move to a paid plan.

Production never gets demo orders, even with `SEED_DEMO_ORDERS=true`.

**Limits** ([ADR-0005](docs/adr/0005-abuse-limits-and-order-alerts.md)): 10 failed logins per address in 15 minutes, 15 orders per address in 10 minutes, 3 orders per phone number per hour. Change them with `LOGIN_ATTEMPTS_PER_15_MIN`, `ORDERS_PER_IP_PER_10_MIN` and `ORDERS_PER_PHONE_PER_HOUR`. Behind a proxy, set `FORWARDED_ALLOW_IPS` to the proxy's addresses (`render.yaml` does this for Render), or all visitors share one limit.

### Order alerts (Telegram, optional)

1. In Telegram, message **@BotFather**, send `/newbot`, and copy the token.
2. Send any message to your new bot, open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser, and copy `chat.id`.
3. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` on the API, then place a test order.

The alert contains the customer's name, phone and address, so use a private chat. If Telegram is down, the order is still saved and the problem is logged.

### Portfolio demo (Firebase Hosting, free)

A public demo that needs no backend: the same UI on an in-browser copy of the API, with sample data kept in the visitor's browser. It is clearly labelled, sends no orders and blocks WhatsApp. Why: [ADR-0004](docs/adr/0004-firebase-portfolio-demo.md).

GitHub publishes it (`.github/workflows/publish-demo.yml`) after each merge to `main` that changes the frontend, then checks that https://accessory-store-2c089.web.app serves the new version. To publish by hand: *Actions → Publish demo → Run workflow*.

One-time setup:

1. In Google Cloud, project `accessory-store-2c089`, create a service account named `github-publish` with only two roles: **Firebase Hosting Admin** and **API Keys Viewer**.
2. Create a JSON key for it and paste the file's content into the GitHub secret `FIREBASE_DEPLOY_KEY` (*Settings → Secrets and variables → Actions*). Then delete the file. Never commit or share it.

From a computer: `npm --prefix frontend ci && npx -y firebase-tools login && npx -y firebase-tools deploy --only hosting`.

Demo admin: `demo@example.com` / `demo1234` at `/#admin`. The real store never uses this mode.

## Working with Claude Code

`CLAUDE.md` holds the rules for both apps, and `.claude/agents/` has six agents (architect, reviewer, test writer, migration guard, API contract keeper, UI/UX designer). Decisions are recorded in [`docs/adr/`](docs/adr/).
