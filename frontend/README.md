# Phone Accessories Store & Admin Dashboard (DZ Shop)

> **Now part of the accessory-store monorepo** (`frontend/`). The architecture notes below describe the original local-first version; the app now runs on the API in `backend/` (see "Development (monorepo)"). Run it with `npm run dev` here, or `make web` / `docker compose up` from the repo root.

A highly premium, local-first, responsive web application tailored for e-commerce in Algeria. This project integrates a stunning storefront (optimized for local phone accessories sales) with a powerful, real-time administrative dashboard.

## Development (monorepo)

```bash
npm ci                 # install exactly what package-lock.json says
npm run dev            # http://localhost:3000 (expects the API at VITE_API_URL, default http://localhost:8000)
npm run gen:api        # regenerate src/api/schema.d.ts after docs/openapi.json changes (commit it)
npm run lint           # TypeScript type check
npm test               # Vitest unit + component tests
npm run e2e            # Playwright smoke test (needs `docker compose up` from the repo root; places a real order)
npm run build
```

Everything goes through the typed client in `src/api/` (see ADR-0003). The storefront loads products, wilaya fees and shop settings and sends orders to `POST /orders`; the admin dashboard (`#admin`, lazy-loaded from `src/components/admin/`) signs in with the API's admin account and manages orders, products, delivery prices and settings.

---

## 🏗️ Architectural Paradigm & Design Patterns

### 1. Concept First: Local-First State Engine & Persistence
The system employs a client-side unified state machine utilizing React state hooks synchronized to `localStorage`. Instead of standard stateless request-response architectures that rely on heavy server databases, this local-first architecture ensures instant interactive times ($TBT \approx 0\text{ms}$) and complete offline operational capabilities.

```mermaid
graph TD
    A[Vite/React Shell] --> B[App.tsx Unified State Engine]
    B --> C[localStorage Serialization]
    B --> D[LandingPage.tsx - Storefront View]
    B --> E[AdminDashboard.tsx - Management View]
    D -->|onPlaceOrder| B
    E -->|onUpdateProduct / onUpdateConfig| B
    E -->|JSON Export / Import| F[Backup & Recovery System]
```

#### State Synchronization Flow
To prevent state drift, mutations are structured as unidirectional data flows:
1. **Mutation Trigger**: User adds a product or submits an order.
2. **State Updates**: React updates the virtual DOM state (`products`, `orders`, `config`, `wilayas`).
3. **Reactive Serialization**: Side-effect listeners (`useEffect`) serialize the modified collection back to `localStorage` atomically.
4. **Data Isolation**: Each key (`dz_shop_products`, `dz_shop_orders`, `dz_shop_config`, `dz_shop_wilayas`) acts as a decoupled document table.

---

## ⚡ The Senior vs. Junior Developer Comparative Framework

To understand the robustness of this system, we contrast the engineering patterns implemented here with standard junior-level approaches:

| Dimension | Junior Developer Approach | Elite Professional Approach |
| :--- | :--- | :--- |
| **State Sync & Cohesion** | Ad-hoc `localStorage.setItem` calls scattered across multiple page components, causing split-brain synchronization issues. | Single Unified State Engine in [App.tsx](file:///Users/morsistoredz/antigravity/Phone-Accessories-Store-and-Dashboard/src/App.tsx) propagating immutable updates downward via strict callbacks. |
| **Routing & Navigation** | Memory-only conditional rendering (`showAdmin` state variable) that loses page context on refresh. | Hash-based routing (`#admin`) integrated with reactive window event listeners (`hashchange`) to preserve URL-based state sharing. |
| **Financial Arithmetic** | Using raw floats for currency representation, leading to floating-point precision loss during multi-item calculations. | Integers representing exact Algerian Dinar values, preventing logical rounding errors during invoice collation. |
| **Data Integrity (Import/Export)** | Unvalidated `JSON.parse` operations that can crash the app with malformed configurations or incomplete fields. | Transactional schema validation checking array presence and object properties before committing imports to persistence. |

---

## 🌟 Key Features

### 🛒 Elegant Storefront
- **Premium Grid & Layout**: Fully responsive card-based system displaying product categories, images, specifications, and availability indicators.
- **Dynamic Shopping Cart**: Fast drawer system calculating prices, discounts, and real-time shipping fees instantly.
- **Intelligent Algerian Logistics**:
  - Preloaded database of all 69 Algerian Wilayas.
  - Automatic differentiation between Home Delivery (*à domicile*) and Desk Pickup (*Stop Desk*).
  - Dynamic Commune filtering per Wilaya.

### 🛡️ Admin Dashboard (Accessible via `#admin`)
- **Real-Time Logistics Controller**: Toggle Wilaya availability and manually override pricing tiers for home/desk delivery.
- **Store Configuration**:
  - Live WhatsApp order number modifications.
  - Pin-code security controls to prevent unauthorized access.
  - Feature flags for toggling ordering modes (WhatsApp Order vs. Direct Dashboard checkout).
- **Product Catalog Management**: Create, update, or delete products with feature bullet points and multi-image configurations.
- **Order Processing Station**: Track, filter, search, change order statuses (Pending, Shipped, Completed, Cancelled), and read specific customer notes.
- **Backup & Recovery Center**: Full database exports and validation-checked JSON imports to facilitate seamless environment migration.

---

## ⚙️ Tech Stack

- **Framework**: React 19 (TypeScript)
- **Bundler**: Vite 6
- **Styling**: Tailwind CSS v4 (incorporating modern, highly interactive, responsive utility frameworks)
- **Icons**: Lucide React
- **Animations**: Motion (Framer Motion)
- **Local Storage**: Atomic JSON Serialization

---

## 🚀 Setup & Installation

### Prerequisites
Ensure you have **Node.js** (v18+) and **npm** installed.

### 1. Install Dependencies
```bash
npm ci
```

### 2. Run the Development Server
```bash
npm run dev
```
Open your browser and navigate to `http://localhost:3000`.

### 3. Production Compilation
To build the optimized static asset bundle:
```bash
npm run build
```

---

## 📂 Codebase Anatomy

- [`src/App.tsx`](file:///Users/morsistoredz/antigravity/Phone-Accessories-Store-and-Dashboard/src/App.tsx): Root component hosting the state orchestrator, persistence loops, and view Router.
- [`src/types.ts`](file:///Users/morsistoredz/antigravity/Phone-Accessories-Store-and-Dashboard/src/types.ts): Declarative TypeScript interfaces guaranteeing type-safety across models.
- [`src/components/LandingPage.tsx`](file:///Users/morsistoredz/antigravity/Phone-Accessories-Store-and-Dashboard/src/components/LandingPage.tsx): The storefront visual shell.
- [`src/components/AdminDashboard.tsx`](file:///Users/morsistoredz/antigravity/Phone-Accessories-Store-and-Dashboard/src/components/AdminDashboard.tsx): The control panel view.
- [`src/data/`](file:///Users/morsistoredz/antigravity/Phone-Accessories-Store-and-Dashboard/src/data/): Contains initial seed files for Wilayas pricing structure and default products.
