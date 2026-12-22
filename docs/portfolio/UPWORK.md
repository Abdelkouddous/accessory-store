# Upwork portfolio entry: Accessory Store (full stack)

Status: **ready to upload.** Images go through Upwork's own upload page first; then a preview is created and published only after the owner approves it.

## Title (≤ 70 characters)
Cash-on-Delivery E-commerce: React Storefront + FastAPI + PostgreSQL

## Role
Full-Stack Developer (solo): API, database, React storefront and admin, testing, deployment

## Project goal
Turn a browser-only Algerian phone-accessories store (products, orders and an admin PIN stored in localStorage) into a real cash-on-delivery shop with a secure backend, server-side prices and an admin the owner can trust.

## Description
An Algerian phone-accessories shop had an Arabic storefront and admin dashboard that ran entirely in the browser: products, orders and delivery prices lived in localStorage, and the admin PIN sat in the page's code. Anyone could change a price before ordering.

I rebuilt it as a full-stack product:
- FastAPI + PostgreSQL API organised as a modular monolith (catalog, shipping, orders, shop settings, admin auth), with interactive Scalar API docs.
- Cash-on-delivery orders where the server prices everything. The browser sends only product ids and quantities; delivery fees cover all 58 wilayas (home or stop-desk), and PostgreSQL enforces total = items + delivery.
- Mobile-first Arabic (right-to-left) storefront in React 19 + TypeScript: the customer sees the delivery fee before ordering, and the confirmation shows the server's final total and order number.
- Admin dashboard with a real login (email + hashed password, JWT), cash still to collect from couriers, order search and filters, and only the valid next status for each order (pending → shipped → completed, or cancelled).
- Built for slow cold starts: a "waking up" screen, and a timed-out order is never re-sent automatically; the customer is told it may already be registered.

How it was verified: 51 API tests on a real PostgreSQL, 108 UI tests, an end-to-end test (a customer orders on mobile, the admin ships it, the API confirms), a typed API client generated from the OpenAPI contract, and GitHub Actions CI on every pull request. Docker Compose for local runs and a Render blueprint for deployment.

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
