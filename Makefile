# Développement local entièrement dockerisé (docker-compose.dev.yml).
# Seuls Docker et make sont nécessaires sur la machine.

COMPOSE      := docker compose -f docker-compose.dev.yml $(if $(wildcard docker-compose.dev.override.yml),-f docker-compose.dev.override.yml)
# Conteneur Node jetable (même image et mêmes montages que le back) pour l'outillage.
NODE         := $(COMPOSE) run --rm --no-deps back
PG_USER      := vas
PG_DB        := vas
DATABASE_URL := postgresql://vas:vas@localhost:5434/vas?schema=public

.DEFAULT_GOAL := help
.PHONY: help setup env images up up-reco down restart ps logs logs-back logs-front shell \
        db-up db-psql deps codegen migrate migrate-status migration seed reset \
        build lint test test-back test-front

help: ## Affiche cette aide
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "} {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

setup: env images up seed ## Installation complète (première fois)
	@echo "Prêt : http://localhost:5173 (back :3000, adminer :8080)"

env: ## Crée back/.env et front/.env depuis les exemples (sans écraser)
	@test -f front/.env || cp front/.env.example front/.env
	@if [ ! -f back/.env ]; then \
		cp back/.env.example back/.env; \
		sed -i 's#^DATABASE_URL=.*#DATABASE_URL="$(DATABASE_URL)"#' back/.env; \
		sed -i "s#^BETTER_AUTH_SECRET=.*#BETTER_AUTH_SECRET=\"$$(openssl rand -base64 32)\"#" back/.env; \
		echo "back/.env créé"; \
	else echo "back/.env existe déjà, inchangé"; fi

images: ## Construit l'image Node de dev
	$(COMPOSE) build deps

# --- Stack -------------------------------------------------------------------

up: ## Lance tout : postgres, deps, back (:3000), front (:5173), adminer (:8080)
	$(COMPOSE) up -d
	@echo "Démarrage en cours ; suivre avec 'make logs'. Front : http://localhost:5173"

up-reco: ## Lance aussi le moteur de recommandation (:8001, nécessite le datalake)
	$(COMPOSE) --profile reco up -d --build reco

down: ## Arrête et supprime les conteneurs (la base est conservée)
	$(COMPOSE) --profile reco down

restart: ## Redémarre back et front
	$(COMPOSE) restart back front

ps: ## État des conteneurs
	$(COMPOSE) ps -a

logs: ## Logs back + front
	$(COMPOSE) logs -f back front

logs-back: ## Logs du back
	$(COMPOSE) logs -f back

logs-front: ## Logs du front
	$(COMPOSE) logs -f front

shell: ## Shell dans le conteneur back
	$(COMPOSE) exec back bash

# --- Base de données ----------------------------------------------------------

db-up: ## Démarre seulement Postgres (+ adminer)
	$(COMPOSE) up -d --wait postgres $(if $(wildcard docker-compose.dev.override.yml),adminer)

db-psql: ## Ouvre psql sur la base locale
	$(COMPOSE) exec postgres psql -U $(PG_USER) -d $(PG_DB)

migrate: db-up ## Applique les migrations existantes (non interactif)
	$(NODE) npm run prisma:migrate -w back

migrate-status: db-up ## État des migrations
	$(NODE) sh -c "cd back && npx prisma migrate status"

migration: db-up ## Crée une migration après modification de schema.prisma (prisma migrate dev)
	$(NODE) npm run db:migrate

seed: db-up ## Seed : utilisateurs, réglages
	$(NODE) npm run db:seed

reset: db-up ## ⚠ Vide la base LOCALE, réapplique les migrations et le seed
	$(NODE) npm run db:reset

# --- Outillage ----------------------------------------------------------------

deps: ## Réinstalle les dépendances + codegen + client Prisma
	$(COMPOSE) run --rm deps

codegen: ## Génère les types GraphQL (back + front)
	$(NODE) npm run codegen

build: ## Build complet (codegen + back + front + cli-admin)
	$(NODE) npm run build

lint: ## Lint back + front
	$(NODE) npm run lint

test: test-back test-front ## Tous les tests unitaires

test-back: ## Tests back (Jest)
	$(NODE) npm run test -w back

test-front: ## Tests front (Vitest)
	$(NODE) npm run test -w front
