#!/usr/bin/env bash
# Despliegue en el server: actualiza el código y reconstruye. Uso:  bash deploy.sh
# El modo (sin dominio / con dominio) lo decide ENABLE_TLS en .env.
set -euo pipefail
cd "$(dirname "$0")"

[ -f .env ] || { echo "Falta .env: copia .env.prod.example a .env y completa los secretos."; exit 1; }
docker network inspect traefik-public >/dev/null 2>&1 \
  || { echo "No existe la red traefik-public: levanta primero el Traefik del server."; exit 1; }

# Se lee solo ENABLE_TLS (no se hace `source` del .env: sus valores pueden llevar caracteres especiales).
# Se admite un comentario inline (`ENABLE_TLS=true  # prod`); cualquier otro valor aborta en vez de
# caer en silencio al modo sin dominio (HTTP, CORS abierto).
ENABLE_TLS=$(grep -E '^ENABLE_TLS=' .env | tail -n1 | cut -d= -f2- | sed -E "s/[[:space:]]+#.*$//" | tr -d " \"'\r" || true)
case "${ENABLE_TLS:-false}" in
  true)  OVERLAY=compose.tls.yml ;;
  false) OVERLAY=compose.ip.yml ;;
  *) echo "ENABLE_TLS debe ser 'true' o 'false' (valor leído: '$ENABLE_TLS')."; exit 1 ;;
esac
echo "[deploy] cantoral-front · overlay: $OVERLAY"

git pull --ff-only
# --wait: espera a que los contenedores estén sanos; si la API entra en crash-loop el deploy FALLA.
docker compose -f compose.prod.yml -f "$OVERLAY" up -d --build --remove-orphans --wait --wait-timeout 180
docker compose -f compose.prod.yml -f "$OVERLAY" ps
echo "[deploy] Deployment Completed"
