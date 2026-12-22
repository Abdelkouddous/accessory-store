# Upwork portfolio entry: Accessory Store (full stack)

Status: **ready to upload.** Images go through Upwork's own upload page first; then a preview is created and published only after the owner approves it.

## Title (≤ 70 characters)
Cash-on-Delivery E-commerce: React Storefront + FastAPI + PostgreSQL

## Role
Full-Stack Developer (solo): API, database, React storefront and admin, testing, deployment

## Project goal
Turn a browser-only Algerian phone-accessories store (products, orders and an admin PIN stored in localStorage) into a real cash-on-delivery shop with a secure backend, server-side prices and an admin the owner can trust.

## Description (Upwork limit: 600 characters)
Rebuilt a browser-only Arabic phone-accessories store as a full-stack cash-on-delivery shop.

- Server-side pricing: the browser sends only product ids and quantities
- Delivery fees for all 58 wilayas, home or stop-desk
- Mobile-first Arabic (RTL) storefront in React + TypeScript
- Admin with secure login, cash to collect, order search and valid status steps only
- FastAPI + PostgreSQL API with interactive docs

Verified with 51 API tests, 108 UI tests, an end-to-end order test and CI on every pull request. Runs in Docker, with a Render blueprint. Screens show sample data.

## Skills (5)
React · FastAPI · PostgreSQL · TypeScript · Docker

## Media (order = display order; first is the cover)
| # | File | Shows |
|---|---|---|
| 1 | `01-cover.png` | Title, key numbers, real desktop store + mobile confirmation |
| 2 | `02-storefront.png` | Mobile customer journey: browse, checkout, confirmed |
| 3 | `03-admin.png` | Admin dashboard: COD stats, orders, allowed status actions |
| 4 | `04-architecture.png` | Architecture, server-side pricing, status rules |
| 5 | `05-quality.png` | Scalar API docs, test counts, CI |

All images are 3200×2400 PNG (4:3), under 2 MB each, rendered from `src/*.html` with `node docs/portfolio/src/render.js`. The screenshots inside them come from `docs/screenshots/` (captured from the running app).

## Project URL
Leave empty until the app is deployed on Render. The GitHub repo is private.

## Honesty notes
- Every number comes from the repo on the `feat/admin-api` stack: 58 wilayas, 20 endpoints, 51 + 108 + 1 tests.
- Screens show **sample data** (fake customers created through the API); the cover says so.
- The storefront/admin connection lives in PRs #5–#7, which are under review. Merge them before publishing so the entry matches `main`.
