# Cantoral PWA — desarrollo local en Docker (Vite con HMR en http://localhost:5173).
# Uso:  make        (lista los comandos)      make up      make logs
# Requiere la API en :3000 (cd ../cantoral-back && make up). Producción: ver Dockerfile y deploy.sh.

SHELL := bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := help
MAKEFLAGS += --no-print-directory

COMPOSE := docker compose -f compose.dev.yml
# Comandos puntuales: instalan dependencias si hace falta y corren en un contenedor efímero.
RUN = $(COMPOSE) run --rm --no-deps app sh -c 'sh scripts/ensure-deps.sh && $(1)'

n ?= 100

.PHONY: help up down restart logs ps build lint test sh clean

help: ## Muestra esta ayuda
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

.env: ## (automático) crea .env desde .env.example si falta
	cp .env.example .env
	@echo "Creado .env desde .env.example."

up: .env ## Levanta Vite con HMR (instala deps solo si cambió el lock) en :5173
	$(COMPOSE) up -d --wait --wait-timeout 300
	@echo "Front listo en http://localhost:5173"
	@curl -fs -o /dev/null -m 3 http://localhost:3000/api/v1/health \
		|| echo "AVISO: la API no responde en :3000. Levántala: cd ../cantoral-back && make up"

down: ## Detiene y elimina el contenedor (el volumen de node_modules se conserva)
	$(COMPOSE) down

restart: ## Reinicia Vite (aplica cambios de .env)
	$(COMPOSE) restart app

logs: ## Sigue los logs de Vite (n=líneas previas)
	$(COMPOSE) logs -f --tail=$(n) app

ps: ## Estado del contenedor
	$(COMPOSE) ps

build: ## Build de producción de verificación (sale a /tmp: no ensucia dist/ ni los iconos)
	$(call RUN,npx vite build --outDir /tmp/dist --emptyOutDir)

lint: ## oxlint
	$(call RUN,npm run lint)

test: ## Vitest (una pasada)
	$(call RUN,npm test)

sh: ## Shell dentro del contenedor de desarrollo
	$(COMPOSE) exec app sh

clean: ## Detiene y BORRA el volumen de node_modules (pide confirmación)
	@read -r -p "Esto borra el volumen de node_modules (se reinstala en el próximo 'make up'). ¿Continuar? [y/N] " ans; \
	if [[ "$$ans" =~ ^[yY]$$ ]]; then $(COMPOSE) down -v --remove-orphans; else echo "Cancelado."; fi
