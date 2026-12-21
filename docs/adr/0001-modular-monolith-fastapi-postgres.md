# ADR-0001: Modular monolith on FastAPI + PostgreSQL

- **Status:** Accepted (records decisions already in the code)
- **Date:** 2026-12-21
- **Deciders:** project owner

## Context
The storefront kept products, orders, delivery prices and settings in the browser (`localStorage`), with an admin PIN in client code. A real backend was needed for a small cash-on-delivery shop: one admin, a few hundred products, thousands of orders, cheap hosting.

## Options considered
1. **Modular monolith, FastAPI + PostgreSQL + SQLAlchemy/Alembic.** One deployable, clear module folders, typed schemas, OpenAPI for free. Effort M.
2. **Backend-as-a-service (Supabase/Firebase).** Fastest start, but business rules (server-side pricing, status flow) end up split between row-level policies and client code. Effort S, harder to test.
3. **Microservices per domain.** Independent deploys, but far more infrastructure than one admin and one storefront need. Effort L.

## Decision
Option 1. Modules: `catalog`, `shipping`, `orders`, `shop`, `auth`, each with models/schemas/router/service. Sync SQLAlchemy 2 + psycopg 3 (simpler to test; throughput is not a constraint). Admin auth with JWT bearer tokens and bcrypt-hashed passwords. Scalar for interactive docs.

## Consequences
- Positive: one place for the business rules, real constraints in Postgres, tests against the same database engine as production.
- Trade-offs: modules share one database; boundaries are kept by convention (CLAUDE.md) plus review, not by separate deploys.
- Revisit if: several stores (multi-tenancy), customer accounts, or payment providers are added.
