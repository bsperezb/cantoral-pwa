#!/bin/sh
# Instala dependencias dentro del contenedor de desarrollo SOLO si package-lock.json cambió.
# `node_modules` vive en un volumen con nombre (no en el árbol del host): se marca el hash del lock allí.
set -eu

MARK=node_modules/.lock-hash
HASH=$(md5sum package-lock.json | cut -d' ' -f1)

if [ ! -f "$MARK" ] || [ "$(cat "$MARK")" != "$HASH" ]; then
  echo "[deps] package-lock.json cambió (o primera vez): npm ci"
  npm ci
  echo "$HASH" > "$MARK"
else
  echo "[deps] dependencias al día"
fi
