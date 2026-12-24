# ADR-0006: Outside Postgres for the first live version

- **Status:** Proposed
- **Date:** 2026-12-24
- **Deciders:** repository owner

## Context
Render's free Postgres expires after 30 days, which would delete real orders. The owner chose a free outside database to prove the shop works before paying.

## Options considered
1. **Paid Render Postgres**: simplest wiring, monthly fee.
2. **Neon free plan**: no expiry; sleeps when idle, monthly compute limit, short restore window.

## Decision
We choose **Neon**, in the same region as the API (Frankfurt), through its **direct** connection string. One API process with a small connection pool doesn't need Neon's pooler, and migrations must not go through it.

Render checks `/health/live`, which doesn't query the database. `/health` still does, but polling it would keep the database awake and use up the free compute. A broken database still stops a deploy, because migrations run before the server starts.

## Consequences
- Positive: free, orders don't expire, still plain Postgres (moving is `pg_dump` + a new `DATABASE_URL`).
- Trade-offs accepted: the first request after a quiet period is slower; Render won't restart the API when only the database is down.
- Risks: at the monthly limit the database stops until the next period, and the free restore window is short. Move to a paid plan before relying on the shop, and back up until then.

## Implementation plan
- Migration needed: no
- API changes: none in the contract (`/health/live` is not part of it)
- Tests: `backend/tests/test_launch_safety.py`
