# ADR-0005: Abuse limits and Telegram order alerts

- **Status:** Proposed
- **Date:** 2026-12-24
- **Deciders:** repository owner (by approving the pull request)

## Context
Before the first real customer, three gaps had to close: anyone could flood `POST /orders` or guess the admin password without limit, the owner only learned about an order by opening the dashboard, and the Render blueprint seeded fake orders and a placeholder WhatsApp number. The API runs as one process on one instance.

## Options considered
1. **Counters in memory** (S): no new service or dependency; reset on restart, not shared between instances.
2. **Counters in Redis** (M): survive restarts and scale out, but add a paid service this shop doesn't need yet.
3. **CAPTCHA** (M): stops more bots, but adds friction and a third party to every order.

For alerts: Telegram (free, instant, one HTTPS call) over email (needs an SMTP account) and WhatsApp Business (paid, approval process).

## Decision
We choose **in-memory sliding windows** and **Telegram**.
- Login: 10 failures per address in 15 minutes; a success clears them. No per-account lock, which would let anyone lock the owner out.
- Orders: 15 per address in 10 minutes (Algerian mobile customers often share a public address) and 3 per phone number per hour. Only created orders count.
- The address comes from `X-Forwarded-For` only through proxies listed in `FORWARDED_ALLOW_IPS`; the previous `*` let a visitor invent one.
- The alert is sent after the response, once, without retries. It can't fail or slow an order.
- In production, demo orders are never seeded and WhatsApp starts off.

## Consequences
- Positive: no new dependency, table or service.
- Trade-offs accepted: limits reset when the instance restarts; a distributed attack from many addresses is not stopped; an alert is lost if Telegram is down (the order is still in the admin). Customer details pass through Telegram.
- Risks: running several workers or instances multiplies the limits; move the counters to Redis or Postgres first. The Cloudflare ranges in `render.yaml` can change.
- The in-browser demo (ADR-0004) has no limits, because nobody else can reach it.

## Implementation plan
- Migration needed: no
- API changes: non-breaking (`429` with `Retry-After` on `POST /orders` and `POST /auth/login`)
- Tests: `backend/tests/test_launch_safety.py`
