.PHONY: dev seed rebuild-api test migrate upgrade e2e

dev:
	docker compose -f infra/docker-compose.yml up --build

rebuild-api:
	docker compose -f infra/docker-compose.yml build api

migrate: upgrade
upgrade:
	docker compose -f infra/docker-compose.yml exec -e POSTGRES_HOST=postgres api alembic upgrade head

seed:
	docker compose -f infra/docker-compose.yml exec -e POSTGRES_HOST=postgres api python /repo/scripts/seed_demo.py

test:
	cd apps/api && python -m pytest tests -v -x

e2e:
	docker compose -f infra/docker-compose.yml up -d --build
	cd apps/web && pnpm exec playwright test
