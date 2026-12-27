![Accessory Store: a full-stack e-commerce shop with storefront, checkout and admin dashboard](docs/cover.png)

# Accessory Store

**A complete e-commerce shop, from product page to paid delivery.** Customers order with one short form, no account needed, and pay cash on delivery. The owner manages orders, products and delivery prices from a private dashboard.

[![CI](https://github.com/Abdelkouddous/accessory-store/actions/workflows/ci.yml/badge.svg)](https://github.com/Abdelkouddous/accessory-store/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React_19-20232a?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169e1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ed?logo=docker&logoColor=white)

### [▶ Try the live demo](https://abdelkouddous.github.io/accessory-store/)

Place an order, then open the [admin dashboard](https://abdelkouddous.github.io/accessory-store/#admin) with `demo@example.com` / `demo1234` and ship it. The demo uses sample data that stays in your browser, so try anything you like.

![Storefront home page](docs/screenshots/en/store-desktop.webp)

## What it does

**For customers**
- Browse by category, see delivery costs before ordering, and check out without creating an account
- Home delivery or pickup point, priced for each of Algeria's 69 provinces
- English, French and Arabic, with a true right-to-left layout
- Designed for phones first, with an optional WhatsApp confirmation

**For the shop owner**
- See cash to collect, pending orders and sold-out products at a glance
- Search and filter orders, then move them from pending to shipped to paid
- Edit products, sale prices, delivery fees and store settings
- Get a Telegram message for every new order (optional)

| Checkout | Order received | Arabic, right to left |
|:---:|:---:|:---:|
| <img src="docs/screenshots/en/m-checkout-en.webp" width="240" alt="Mobile checkout with delivery options and the estimated total"> | <img src="docs/screenshots/en/m-success-en.webp" width="240" alt="Order confirmation with order number and total"> | <img src="docs/screenshots/en/m-home-ar.webp" width="240" alt="The same store in Arabic, laid out right to left"> |

![Admin dashboard: sales figures and orders with their next actions](docs/screenshots/en/admin-orders.webp)

More screens: [products](docs/screenshots/en/admin-products.webp) · [delivery prices](docs/screenshots/en/admin-shipping.webp) · [API reference](docs/screenshots/scalar.png)

## E-commerce problems it solves

| Risk for a shop | How this project handles it |
|---|---|
| A customer changes the price in the browser | The server ignores prices it receives and calculates every total from the database |
| Editing a product rewrites past orders | Each order keeps its own copy of the title, price and image |
| A slow connection creates the same order twice | Orders are never re-sent automatically, and the customer is told what to do |
| Fake orders and password guessing | Limits per phone number and per address, based on the visitor's real address |
| An order skips a step or is changed twice | Only valid status changes are accepted, on the server |
| Customer data leaks | Order lookup needs both the order number and the phone, and every admin route requires sign-in |

## Architecture

```mermaid
flowchart LR
    C([Customer]) --> W[Storefront<br/>React + TypeScript]
    O([Shop owner]) --> A[Admin dashboard<br/>signed in]
    W --> API[REST API<br/>FastAPI]
    A --> API
    API --> DB[(PostgreSQL)]
    API -. new order .-> T[Telegram alert]
```

| Layer | Built with |
|---|---|
| **Frontend** | React 19, TypeScript, Tailwind CSS 4, Vite. API types are generated from the backend's contract |
| **Backend** | Python 3.13, FastAPI, SQLAlchemy 2, Pydantic, Alembic migrations, JWT sign-in |
| **Database** | PostgreSQL, with constraints that protect prices, totals and quantities |
| **Quality** | GitHub Actions on every change, Docker, interactive API reference |

The backend is a modular monolith: catalog, orders, shipping, shop and sign-in are separate modules in one simple deployment. The reasons behind each major choice are in the [decision records](docs/adr/).

## Quality

- **70+ API tests** on a real PostgreSQL database, covering prices, order rules, limits and sign-in
- **140+ interface tests**, including one that fails if a translation is missing
- **An end-to-end test** that places an order on a phone screen and ships it from the dashboard
- Checks that the API, its documentation, the database migrations and the frontend types all agree

## Run it locally

You need Docker.

```bash
git clone https://github.com/Abdelkouddous/accessory-store.git
cd accessory-store
docker compose up --build
```

| | |
|---|---|
| Store | http://localhost:3000 (add `?lang=en` for English) |
| Admin | http://localhost:3000/#admin, `admin@example.com` / `change-me-please` (local only) |
| API reference | http://localhost:8000/docs |

`make test` runs the backend tests and `make web-check` the frontend ones. See the [backend](backend/README.md) and [frontend](frontend/README.md) guides for development, and [deployment and operations](docs/DEPLOY.md) to put it online.

## Need a shop like this?

I build online stores, booking platforms and internal tools with React, FastAPI, Laravel and PostgreSQL. This project can be adapted to your products, country, currency, languages and payment methods.

**[Hire me on Upwork](https://www.upwork.com/freelancers/~019d1b44ee416f42c6)** · [More projects on GitHub](https://github.com/Abdelkouddous)
