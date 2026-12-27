# Upwork portfolio entry: Accessory Store (full stack)

Status: **published on Upwork** (2026-12-22), text and demo link updated 2026-12-27.

## Title (≤ 70 characters)
Accessory Store: Cash-on-Delivery Shop (React, FastAPI, PostgreSQL)

## Role
Full-Stack Developer (solo): API, database, React storefront and admin, testing, deployment

## Project goal
Turn a browser-only Algerian phone-accessories store (products, orders and an admin PIN stored in localStorage) into a real cash-on-delivery shop with a secure backend, server-side prices and an admin the owner can trust.

## Description (Upwork limit: 600 characters)
A complete cash-on-delivery shop: storefront, checkout and admin dashboard, in English, French and Arabic.

- Server-side pricing: the browser sends only product ids and quantities
- Delivery fees for 69 provinces, home or pickup point
- Mobile-first React + TypeScript, with true right-to-left Arabic
- Admin with secure login, cash to collect and order search
- FastAPI + PostgreSQL API with interactive docs

Tested with 72 API tests, 142 UI tests and an end-to-end order.

The link opens an interactive demo: sample data, no backend. Admin login is in the top banner. Code is on GitHub.

## Skills (5)
React · FastAPI · PostgreSQL · TypeScript · Docker

## Media (order = display order; first is the cover)
| # | File | Shows |
|---|---|---|
| 1 | `01-cover.png` | Title, key numbers, desktop store + mobile confirmation |
| 2 | `02-storefront.png` | Mobile journey: browse, checkout, order received, plus the Arabic layout |
| 3 | `03-admin.png` | Admin dashboard: COD stats, orders, allowed status actions |
| 4 | `04-architecture.png` | Architecture, server-side pricing, status rules |
| 5 | `05-quality.png` | Scalar API docs, test counts, CI |

All images are 3200×2400 PNG (4:3), about 2 MB or less each, rendered from `src/*.html` with `node docs/portfolio/src/render.js`. The screenshots inside them come from `docs/screenshots/en/` (the demo, in English).

## Project URL
https://abdelkouddous.github.io/accessory-store/

## Accuracy
- Numbers come from `main`: 3 languages, 20 endpoints, 72 + 142 + 1 tests. Update the frames and this text together.
- Screens show sample data (fake customers), and the images say so.
