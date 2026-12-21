# Accessory Store monorepo. Backend targets delegate to backend/Makefile; frontend uses npm.
.PHONY: install db migrate seed run test web web-install web-check up down

install:      ## backend venv + frontend node_modules
	$(MAKE) -C backend install
	npm --prefix frontend ci
db:           ## Postgres only (Docker)
	$(MAKE) -C backend db
migrate:      ## alembic upgrade head
	$(MAKE) -C backend migrate
seed:         ## reference data + demo orders
	$(MAKE) -C backend seed
run:          ## API with reload → http://localhost:8000/docs
	$(MAKE) -C backend run
test:         ## backend tests (needs `make db`)
	$(MAKE) -C backend test
web:          ## storefront dev server → http://localhost:3000
	npm --prefix frontend run dev
web-check:    ## storefront type check, unit tests and production build
	npm --prefix frontend run lint && npm --prefix frontend test && npm --prefix frontend run build
up:           ## everything in Docker: db + api + web
	docker compose up --build
down:
	docker compose down
