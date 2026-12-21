# ADR-0002: One monorepo for the API and the storefront

- **Status:** Proposed
- **Date:** 2026-12-21
- **Deciders:** project owner (repo layout already chosen; details below proposed)

## Context
The API (this private repo, `Abdelkouddous/accessory-store`) and the storefront (public repo `Abdelkouddous/Phone-Accessories-Store-and-Dashboard`) are one product built by one developer. The next PR connects them: the storefront stops using `localStorage` and the hard-coded PIN `0000` (`src/App.tsx`, `ShopConfig.pinCode` in `src/types.ts`) and calls `/api/v1` with a JWT. That PR touches both sides at once (types, `CORS_ORIGINS`, `VITE_API_URL`, deploy), so two repos would mean two PRs, two CI runs and a contract (`docs/openapi.json`) that can drift from `src/types.ts` without anything failing.

What we found in the code that shapes the details:
- API files sit at the repo root and several paths are hard-coded: `scripts/export_openapi.py` and `tests/test_contract.py` resolve `docs/openapi.json` as `parents[1]/docs`; `tests/conftest.py` loads `Config("alembic.ini")` relative to the cwd; `app/core/config.py` reads `.env` from the cwd; `.claude/hooks/verify.sh` checks `app alembic tests scripts requirements.txt` and runs `.venv/bin/python -m pytest` from the project root; the `.claude/settings.json` deny rules cover only `./.env` and `./.env.*`.
- CI has one job, `test`. If `main` branch protection requires a check named `test`, renaming the job blocks every PR until the owner updates the setting.
- The local storefront clone is **shallow** (`.git/shallow` holds the only commit, `4bdbb4d`). Importing from it would bring in one commit, not the history.
- The storefront has **no lockfile**, so CI can't run `npm ci` yet. `package.json` is named `react-example`. It lists `vite` in both deps and devDeps and has unused AI Studio packages: no file in `src/` imports `@google/genai`, `express` or `dotenv`, and `tsx` is used by no script. `motion` **is** used (`LandingPage.tsx`).
- AI Studio/IDE leftovers: `metadata.json`, `.env.example` (only `GEMINI_API_KEY` / `APP_URL` placeholders), `.vscode/`, and a 3.9 MB `.antigravity/*.pbtxt`. A grep for API keys turned up only the `MY_GEMINI_API_KEY` placeholder. No real secret was seen, but the import still has to be checked (step 3).
- Routing is hash-based (`#admin`), and the dev server runs on port 3000, which matches the API's default `CORS_ORIGINS=http://localhost:3000`.

## Options considered
1. **Monorepo in `accessory-store` (chosen by the owner).** One PR can change the API, the contract and the UI together, with one CI and one Render blueprint. One `CLAUDE.md` and one set of agents apply to both sides. Cost: a one-time restructure and paths to fix. Effort M.
2. **Keep two repos.** No restructure. But every cross-cutting change needs two coordinated PRs, the contract can only be checked across repos (a published package or a copied `openapi.json`), and there are two CI configs and two deploys. The Claude agents (`api-contract-keeper`) can't see the frontend. Effort S now, more every feature after.
3. **Monorepo made public.** Gives the same portfolio visibility as the current public storefront. But it publishes the API, its ADRs, `.claude/` and the Upwork material, and any later slip (a committed `.env`, seed data) becomes public. CLAUDE.md "Never" rules lean towards private. Effort M, ongoing risk.

## Decision
We choose **option 1**: two app folders, with shared concerns at the root.

```
accessory-store/
├── backend/            # app/ alembic/ alembic.ini tests/ scripts/ requirements*.txt
│                       # Dockerfile .dockerignore docker-entrypoint.sh .env.example Makefile README.md
├── frontend/           # imported storefront (Vite + React + TS), with its history
├── docs/               # ADRs, openapi.json (shared contract), design/, portfolio/, scalar-overview.png
├── .claude/  .github/  # one agent setup and one CI for both apps
├── CLAUDE.md           # single file, sections for both apps
├── docker-compose.yml  # db + api + web
├── render.yaml         # Postgres + API (Docker) + static site
├── Makefile            # thin wrapper: delegates to backend/ and frontend/
└── README.md           # short monorepo overview; API details move to backend/README.md
```

Details:

1. **Layout.** `docs/` stays at the root because `openapi.json` is the contract between the two apps, and ADRs and design briefs cover both. Moving it would break links in the portfolio and ADRs for no gain. The cost is two one-line path changes (`parents[1]` to `parents[2]`) in `backend/scripts/export_openapi.py` and `backend/tests/test_contract.py`. Backend commands keep running with cwd `backend/`, so `alembic.ini`, `.env` and the Dockerfile `COPY` lines don't change. The venv moves to `backend/.venv`.
2. **Import with history.** Use `git subtree add --prefix=frontend <github-remote> main`, **without `--squash`**, fetched from GitHub rather than from the shallow local clone. Original commit SHAs are kept, so they still match the public repo. Rejected alternative: `git filter-repo --to-subdirectory-filter` plus an unrelated-histories merge. It makes `git log -- frontend/...` follow history, but it rewrites every SHA and needs an extra tool. The storefront history is a short AI Studio export, so per-file `git log` across the import isn't worth that. Old history stays reachable with `git log <import-merge>^2 -- src/App.tsx`. **This PR must be merged with "Create a merge commit".** A squash merge drops the imported history, and a rebase merge replays the storefront commits at root paths. **The old public repo is the owner's call.** Recommendation: after this PR is merged and Render serves the static site, replace its README with a pointer ("moved into a private monorepo; this repo is archived") and archive it. Until then, leave it as is. Nobody but the owner changes GitHub settings (CLAUDE.md "Never").
3. **CI.** Two parallel jobs in `.github/workflows/ci.yml`:
   - `backend`: `defaults.run.working-directory: backend`, Postgres service, pip cache keyed on `backend/requirements-dev.txt`, then `alembic upgrade head`, `alembic check`, `pytest -q` and `docker build -t accessory-store-api .`.
   - `frontend`: `working-directory: frontend`, `actions/setup-node` with Node 22 and npm cache keyed on `frontend/package-lock.json`, then `npm ci`, `npm run lint` (`tsc --noEmit`) and `npm run build`.

   **No path filters.** With workflow-level `paths:`, a required check that gets skipped stays "pending" and blocks the merge. The frontend job takes about a minute and the backend job a few minutes, which is cheap for one developer. Rejected alternative: a `changes` job using `dorny/paths-filter`. It adds a third-party action to save about a minute. Revisit if CI time starts to hurt.
4. **Local dev.** Root `docker-compose.yml` runs three services:
   - `db`: unchanged.
   - `api`: `build: ./backend`, `env_file: backend/.env` (optional), `CORS_ORIGINS: http://localhost:3000`.
   - `web`: `node:22-alpine`, `working_dir: /app`, bind mount `./frontend:/app`, an anonymous volume for `/app/node_modules`, command `sh -c "npm ci && npm run dev"`, port `3000:3000`, `VITE_API_URL: http://localhost:8000`. The browser calls the API, so this is the host URL, not `api:8000`.

   `VITE_API_URL` is declared now (in `frontend/.env.example` and compose) but is only read in the next PR. Running natively also works: `make -C backend run` plus `npm --prefix frontend run dev`. The backend `Makefile` `db` target uses `docker compose -f ../docker-compose.yml up -d db`.
5. **Render.** One `render.yaml`:
   - Postgres: unchanged.
   - `accessory-store-api`: `runtime: docker`, `rootDir: backend`, `dockerfilePath: ./Dockerfile`, `dockerContext: .`. The env vars stay as they are today. `CORS_ORIGINS` stays `sync: false`; set it to the static site's URL.
   - `accessory-store-web`: `runtime: static`, `rootDir: frontend`, `buildCommand: npm ci && npm run build`, `staticPublishPath: dist`, `routes: [{type: rewrite, source: /*, destination: /index.html}]`, env `NODE_VERSION=22` and `VITE_API_URL` (`sync: false`, set to the API's public `https://…onrender.com` URL).

   The SPA rewrite isn't needed by today's hash routing, but costs nothing and covers path routing later. `rootDir` also limits auto-deploys to changes in that folder. The two public URLs are entered by hand once, not wired with `fromService`, because `fromService.host` doesn't give a public `https://` origin for a web service. Whether paths in `dockerfilePath`/`dockerContext` are relative to `rootDir` is checked in the Blueprint preview before applying (step 9).
6. **Claude setup.**
   - **One root `CLAUDE.md`**, not a split. It's about 60 lines today and grows to about 85 with a short Frontend section, and the business rules must be loaded in every session, including frontend-only ones. The frontend must never send prices, and the admin must stop using the PIN. Revisit with `backend/CLAUDE.md` + `frontend/CLAUDE.md` if the file passes about 150 lines.
   - `verify.sh` cds into `backend/` and checks `backend/{app,alembic,alembic.ini,tests,scripts,requirements.txt}`. It uses `backend/.venv`. It doesn't run frontend checks (CI does that, and a Stop hook should stay fast).
   - `settings.json`: allow rules for root-level wrappers (`make test`, `make -C backend:*`, `npm --prefix frontend run lint`, `npm --prefix frontend run build`). The existing `.venv/bin/...` rules stay for sessions started in `backend/`. Deny rules widen to `Read(**/.env)`, `Read(**/.env.*)`, `Edit(**/.env)`, `Edit(**/.env.*)` so `backend/.env` and `frontend/.env*` are covered.
   - Agent prompts get their paths fixed:
     - `software-architect`: `backend/app/modules`; it may still edit only `docs/adr/`.
     - `test-writer`: `backend/tests/` only.
     - `migration-guard`: `backend/app/modules/*/models.py`, `backend/alembic/versions`, with commands run from `backend/`.
     - `api-contract-keeper`: run the export script from `backend/`; frontend types are now `frontend/src/types.ts`, in this repo. It still edits only `docs/openapi.json`.
     - `ui-ux-designer`: seed data in `backend/app/seed_data/`.
     - `code-reviewer`: run pytest from `backend/`; add a frontend line to the checklist (no prices computed or trusted client-side, no secrets in `VITE_*`).
7. **Scope.** This PR changes structure only. The storefront keeps `localStorage` and the PIN, and there are no edits under `backend/app/` or `alembic/`. **Frontend dependency cleanup goes in this PR**, as its own commit, for two reasons:
   - CI needs a `package-lock.json` now. Generating it with `express`, `@google/genai` and the duplicate `vite` entry, then regenerating it next PR, is churn.
   - The next PR is high-risk (auth, orders, customer data) and should contain only behaviour changes so review can focus on them.

   Removing packages that nothing imports doesn't change the bundle. The cleanup covers:
   - Rename the package to `accessory-store-web`.
   - Remove `@google/genai`, `express`, `dotenv`, `@types/express` and `tsx`. Also remove `esbuild` and `autoprefixer` if build and lint still pass without them. Tailwind 4 and Vite don't need them, and there is no PostCSS config.
   - Drop the duplicate `vite` entry and add `.nvmrc` (`22`).
   - Delete `metadata.json`, `.antigravity/` and `.vscode/`, and add them to `.gitignore`. They stay in history, which is fine: no real secrets were seen, and the source repo is already public.
   - Replace `.env.example` with `VITE_API_URL=http://localhost:8000`.

   Things that change what users see (the `<title>My Google AI Studio App</title>`, `lang="en"`) wait for the next PR.

## Consequences
- **Positive:**
  - One PR, one CI run and one deploy for each feature.
  - `docs/openapi.json` and `frontend/src/types.ts` sit side by side, so the contract keeper can check both.
  - Agents and rules apply to both apps.
- **Trade-offs accepted:**
  - Every backend command now runs from `backend/` (or through a `make` wrapper).
  - Storefront per-file history needs `<import-merge>^2` to see past the import.
  - Both CI jobs run on every PR.
  - Two Render URLs are entered by hand once.
  - The storefront is no longer public unless the old repo is kept as a snapshot.
- **High-risk areas.** No money, order-status or app-code changes, but these touch deploy, auth config and secrets:
  - The `render.yaml` env wiring (`JWT_SECRET`, `ADMIN_*`, `CORS_ORIGINS`).
  - The `.env` deny rules.
  - The import of a third-party-generated tree.

  Each is checked as follows.

| Risk | How it's checked |
|---|---|
| Broken backend paths (alembic.ini, .env, Dockerfile COPY, openapi path) | CI `backend` job green: migrations, `alembic check`, all pytest tests including `test_contract.py`, docker build. Locally, `docker compose up --build` reaches `http://localhost:8000/health`. `git diff -M --stat main -- backend/app backend/alembic` shows only 100% renames. |
| Lost or flattened storefront history | Before pushing, `git rev-list HEAD \| grep 4bdbb4d` finds the original tip, and `git log --oneline <import-merge>^2 \| wc -l` matches `git rev-list --count storefront/main` on the GitHub remote. After merging, the same check on `main`. The PR description says "merge commit only". |
| Shallow import | Fetch from the GitHub URL, not from `/home/user/abdelkouddous/...`. The commit count check above catches a one-commit import. |
| CI path filters skipping jobs | None are used. Both jobs appear on the PR. |
| Required status check renamed (`test` → `backend`/`frontend`) | The owner updates branch protection before merging. Until then, the PR shows a pending `test` check, which is the signal. |
| Secrets carried in by the import | Before committing step 3, run `git log -p storefront/main \| grep -nE 'AIza[0-9A-Za-z_-]{20,}\|sk-[A-Za-z0-9]{20,}\|(API_KEY\|SECRET\|TOKEN)\s*=\s*"?[^"M ]'` and confirm `git ls-files frontend \| grep -E '(^\|/)\.env($\|\.)'` shows only `.env.example`. If a real key turns up, stop and ask the owner (rotate it before anything else). |
| `.env` files readable by Claude in subfolders | After the settings change, ask Claude to read `backend/.env` in a scratch session; it must be denied. |
| Stop hook silently not running | Touch `backend/tests/` with a deliberately failing assertion in a scratch branch; the hook must block finishing. |
| Render paths (`rootDir` vs `dockerContext`) wrong | The owner opens the Blueprint preview (sync, not apply) and checks both services' build settings. Nothing is deployed without the owner asking. |
| Frontend cleanup changes behaviour | `npm run lint` and `npm run build` pass. Compare `dist/assets` sizes before and after the cleanup commit (same within a few bytes). Manual smoke test of the store page and `#admin` with PIN `0000` still working. |

## Implementation plan
Branch `chore/monorepo`, one commit per step and Conventional Commits. Merge with a merge commit.

1. **Move the backend** (`refactor: move API into backend/`). Use `git mv` for `app alembic alembic.ini tests scripts requirements.txt requirements-dev.txt Dockerfile .dockerignore docker-entrypoint.sh .env.example Makefile README.md` into `backend/`. Then:
   - Edit `backend/scripts/export_openapi.py` and `backend/tests/test_contract.py`: `parents[1]` → `parents[2]` for `docs/openapi.json`, and update the messages to `cd backend && python scripts/export_openapi.py`.
   - Edit `backend/README.md`: image path → `../docs/scalar-overview.png`, commands run from `backend/`.
   - Edit `backend/Makefile`: `db`/`up`/`down` targets use `-f ../docker-compose.yml`.
2. **Root wiring for the backend** (`build: point compose and CI at backend/`):
   - `docker-compose.yml`: `api.build: ./backend`, `env_file: backend/.env`.
   - `.github/workflows/ci.yml`: rename job `test` → `backend`, add `working-directory: backend`, `cache-dependency-path: backend/requirements-dev.txt`, `docker build ... .` from `backend/`.
   - `render.yaml`: `rootDir: backend`, `dockerfilePath`, `dockerContext`.
   - `.gitignore`: add `node_modules/` and `dist/`.

   Gate: `cd backend && make test` passes locally, and `docker compose up --build` reaches `/health`.
3. **Import the storefront** (merge commit made by subtree):
   - `git remote add storefront https://github.com/Abdelkouddous/Phone-Accessories-Store-and-Dashboard.git`
   - `git fetch storefront main`
   - Run the secrets grep from the risk table.
   - `git subtree add --prefix=frontend storefront main`
   - Run the history checks from the risk table.
4. **Frontend cleanup** (`chore(frontend): drop AI Studio leftovers and lock deps`):
   - Edit `frontend/package.json` (rename, remove unused deps, fix the duplicate `vite`).
   - Delete `frontend/metadata.json`, `frontend/.antigravity/` and `frontend/.vscode/`, and add them to `frontend/.gitignore`.
   - Rewrite `frontend/.env.example` with `VITE_API_URL`.
   - Add `frontend/.nvmrc`, then run `npm install` to create `frontend/package-lock.json`.

   Gate: `npm run lint && npm run build`, the bundle size comparison, and the manual smoke test.
5. **Frontend in CI, compose and Render** (`ci: add frontend job; compose and render for web`):
   - `.github/workflows/ci.yml`: add the `frontend` job.
   - `docker-compose.yml`: add the `web` service and `CORS_ORIGINS` on `api`.
   - `render.yaml`: add the `accessory-store-web` static site with the rewrite, `NODE_VERSION` and `VITE_API_URL`.
6. **Root Makefile and README** (`docs: monorepo README and root Makefile`):
   - New root `Makefile` with `install`, `db`, `migrate`, `seed`, `run` and `test` delegating to `$(MAKE) -C backend`, `web` running `npm --prefix frontend run dev`, plus `up` and `down`.
   - New root `README.md`: what the repo is, the layout, quick start for both apps, links to `backend/README.md` and `docs/`.
7. **Claude setup** (`chore(claude): paths for monorepo`):
   - `CLAUDE.md`: layout, commands from root/`backend/`, a new "Frontend" section (stack, `npm --prefix frontend run lint|build`, RTL Arabic, no prices or secrets client-side, `VITE_API_URL`), and remove "lives in a separate repo".
   - `.claude/hooks/verify.sh`: `cd backend`, new watched paths, `PY=.venv/bin/python` inside `backend/`.
   - `.claude/settings.json`: allow and deny rules as in Decision 6.
   - `.claude/agents/{software-architect,test-writer,migration-guard,api-contract-keeper,ui-ux-designer,code-reviewer}.md`: path updates as in Decision 6.
8. **ADR status.** Set this ADR to `Accepted` in the same PR once the owner approves it.
9. **Owner-only steps, after review and not done by Claude:**
   - Update the required checks on `main` to `backend` and `frontend`.
   - Merge with a merge commit.
   - Sync the Render Blueprint, set `CORS_ORIGINS` and `VITE_API_URL` and check the preview.
   - Decide whether to archive the old repo and add a pointer README to it.

- **Migration needed:** no. Alembic files move but are unchanged, and `alembic check` must report no drift.
- **API changes:** none. `docs/openapi.json` is unchanged and `test_contract.py` proves it.
- **Tests to add:** no new pytest tests, because behaviour is unchanged. The new CI `frontend` job (type check + build) becomes the frontend's first automated gate. Frontend tests (Vitest) start in the next PR, together with the API client and the JWT login.
