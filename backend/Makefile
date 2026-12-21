# Run from backend/ (or via the root Makefile: make -C backend <target>).
.PHONY: install db migrate seed run test up down

install:   ## create venv and install dev dependencies
	python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
db:        ## start only Postgres
	docker compose -f ../docker-compose.yml up -d db
migrate:   ## apply migrations
	.venv/bin/alembic upgrade head
seed:      ## reference data + demo orders
	.venv/bin/python -m app.seed --demo
run:       ## dev server with reload → http://localhost:8000/docs
	.venv/bin/uvicorn app.main:app --reload --port 8000
test:      ## run the test suite (needs Postgres)
	.venv/bin/pytest -q
up:        ## full stack in Docker
	docker compose -f ../docker-compose.yml up --build
down:
	docker compose -f ../docker-compose.yml down
