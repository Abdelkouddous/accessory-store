# Upwork portfolio entry: Accessory Store API

Status: **draft, not uploaded.** Upwork needs the images uploaded through its own upload page before a portfolio preview can be created.

## Title (≤ 70 characters)
Cash-on-Delivery Store API: FastAPI, PostgreSQL, 58-Wilaya Shipping

## Role
Backend Developer (solo): API design, database, testing, deployment

## Project goal
Replace a storefront's browser-only data (products, orders, delivery prices and a PIN stored in localStorage) with a secure backend an Algerian cash-on-delivery shop can trust.

## Description
An Algerian phone-accessories shop ran its store and admin dashboard entirely in the browser: products, orders and delivery prices lived in localStorage, and the admin PIN sat in the page's code.

I built a FastAPI + PostgreSQL backend for it, organised as a modular monolith (catalog, shipping, orders, shop settings, admin auth):
- Delivery prices for all 58 wilayas, home or stop-desk, editable by the admin.
- Cash-on-delivery orders where the server calculates every price. The client only sends product ids and quantities, and Postgres enforces total = items + delivery.
- An order status workflow (pending → shipped → completed, or cancelled) that rejects invalid changes.
- Algerian mobile number normalisation, and order tracking by order number + phone.
- An admin API secured with JWT and hashed passwords, plus dashboard stats (revenue completed, cash still to collect).
- Interactive API docs with Scalar, so every endpoint can be tested from the browser.

How it was verified: 48 integration tests run against a real PostgreSQL database (migrated down and up on every run), Alembic migrations with a schema-drift check, GitHub Actions CI, and a Docker Compose stack with a health check and a Render deployment blueprint.

Next step: connecting the existing React storefront to this API.

## Skills (5)
FastAPI · PostgreSQL · API Development · Docker · Database Design

## Media (order = display order; first is the cover)
| # | File | Shows |
|---|---|---|
| 1 | `01-cover.png` | Title, key numbers, real Scalar screenshot, sample order |
| 2 | `03-business-rules.png` | Server-side pricing and the order status state machine |
| 3 | `02-architecture.png` | Modules, database, deploy |
| 4 | `04-api-docs.png` | Real Scalar API reference |
| 5 | `05-quality.png` | Tests, migrations, Docker, CI |

All images are 3200×2400 PNG (4:3), under 2 MB each. They're rendered from `src/*.html` with `node src/render.js`.

## Project URL
Leave empty until the API is deployed (Render). The GitHub repo is private, so don't link it unless you make it public.

## Honesty notes
- Every number comes from the repo: 58 wilayas, 20 endpoints (10 admin), 48 tests on `main`.
- The cover shows **sample data** from the seed (a demo order), not a real customer.
- The React storefront exists, but it **does not call this API yet**. The description says so.
- CI: the workflow runs on every push and PR. Its first run on `main` failed at a step-order bug that PR #1 fixes; merge PR #1 before publishing so the claim matches a green build.
