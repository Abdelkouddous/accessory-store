# Deployment and operations

[← Back to the README](../README.md)

## Deploy the real store

`render.yaml` creates the API (Docker) and the storefront (static site). The database is an outside Postgres, [Neon](https://neon.com) for example ([ADR-0006](adr/0006-external-postgres.md)).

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

**Limits** ([ADR-0005](adr/0005-abuse-limits-and-order-alerts.md)): 10 failed logins per address in 15 minutes, 15 orders per address in 10 minutes, 3 orders per phone number per hour. Change them with `LOGIN_ATTEMPTS_PER_15_MIN`, `ORDERS_PER_IP_PER_10_MIN` and `ORDERS_PER_PHONE_PER_HOUR`. Behind a proxy, set `FORWARDED_ALLOW_IPS` to the proxy's addresses (`render.yaml` does this for Render), or all visitors share one limit.

## Order alerts (Telegram, optional)

1. In Telegram, message **@BotFather**, send `/newbot`, and copy the token.
2. Send any message to your new bot, open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser, and copy `chat.id`.
3. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` on the API, then place a test order.

The alert contains the customer's name, phone and address, so use a private chat. If Telegram is down, the order is still saved and the problem is logged.

## Portfolio demo (GitHub Pages, free)

A public demo that needs no backend: the same UI on an in-browser copy of the API, with sample data kept in the visitor's browser. It is clearly labelled, sends no orders and blocks WhatsApp. Why: [ADR-0004](adr/0004-firebase-portfolio-demo.md).

**https://abdelkouddous.github.io/accessory-store/** opens in English, with French and Arabic in the switcher.

GitHub publishes it (`.github/workflows/pages.yml`) after each merge to `main` that changes the frontend, or from *Actions → Publish demo → Run workflow*. It needs no secret. One-time setup: a public repository, then *Settings → Pages → Source: GitHub Actions*.

Demo admin: `demo@example.com` / `demo1234` at `/#admin`. The real store never uses this mode.
