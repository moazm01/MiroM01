.PHONY: lint test scan build up down ps logs smoke ci

APP_VERSION ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo local)
export APP_VERSION

lint:
	npm run lint
	npx tsc --noEmit
	@if command -v hadolint >/dev/null 2>&1; then hadolint Dockerfile.web Dockerfile.api Dockerfile.mcp; fi
	@if command -v actionlint >/dev/null 2>&1 && [ -d .github/workflows ]; then actionlint; fi

test:
	npm test

scan:
	gitleaks detect --source . --no-banner
	npm audit --audit-level=high || true

build:
	docker compose build

up:
	docker compose up -d --wait

down:
	docker compose down

ps:
	docker compose ps

logs:
	docker compose logs -f --tail=100

smoke:
	bash devops/scripts/smoke.sh http://localhost:3100 http://localhost:3101 http://localhost:3102

ci: lint test build
