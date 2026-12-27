# ADR-0004: Public portfolio demo on Firebase Hosting, without a backend

- **Status:** Proposed
- **Date:** 2026-12-23
- **Deciders:** project owner

> **Update, 2026-12-27:** the demo is now published on GitHub Pages by `.github/workflows/pages.yml`, because the owner wants no deploy key and no other host. Everything else here still applies. `firebase.json` stays while the old address is in use.

## Context
Clients should be able to try the store from a link. `render.yaml` deploys the full stack, but on the free plan the API sleeps when idle and the database is time-limited, which makes a poor first impression. The owner's Kitab project solves this with Firebase Hosting (free Spark plan) and a demo mode that runs in the browser, and asked for the same here.

This touches CLAUDE.md rule 1 (prices come from the database) and the frontend rule that the browser never computes prices as truth.

## Options considered
1. **Render full stack only.** Shows the real API, but with slow first visits and a database that expires.
2. **Firebase Hosting + in-browser demo API (chosen).** Free and always on. It doesn't show the real backend, so it must say so.
3. **Firebase Hosting + API on Cloud Run.** Real backend, but needs a billing account and a hosted Postgres.

## Decision
- `npm run build:demo` sets `VITE_DEMO_MODE=true` and builds to `frontend/dist-demo`. `firebase.json` serves that folder and runs that build before every deploy, so a normal build can't be published by mistake.
- The demo plugs in as the `fetch` of `src/api/http.ts` (`src/demo/demoFetch.ts`). The UI, mappers, types and error messages are the real ones; no component knows about the demo.
- Demo code is loaded only when `VITE_DEMO_MODE` is `"true"`. Vite drops it from normal builds, and CI fails if it finds any there.
- Data lives in the visitor's `localStorage`. **There is no real order, so no price in the demo is "truth"**: rules 1-6 still hold for the real store. The demo still ignores prices sent by the client, as the server does.
- A banner is always visible: sample data, no order is sent, demo login, reset button.
- WhatsApp links are blocked and the shop number is not a real one, so the demo contacts nobody.
- The demo login is public by design. It opens only the visitor's own sample data and exists on no server.

## Consequences
- The API rules now exist twice. When an API rule changes, change `src/demo/` too. Tests check that the seed files match the backend's; types come from the generated contract.
- The demo is not proof that the backend works. Portfolio text must call it an interactive demo.
- `render.yaml` is unchanged and remains the way to deploy the real store.

## Verification
- `src/demo/__tests__/demo.test.ts` drives the demo through the real API client.
- On 2026-12-23, 63 identical requests were sent to the real API (PostgreSQL) and the demo: same status codes and same bodies, ignoring ids, dates and tokens.
