# Cantoral PWA

PWA para visualizar cantos con acordes, transposición y uso offline — pensada para coros parroquiales. Vue 3 + Vite, sin frameworks CSS. Consume la API de [`cantoral-back`](https://github.com/bsperezb/cantoral-back).

## Características

- **Motor de acordes** con detección heurística, transposición ±12 semitonos y conversión latino ↔ inglés (Do ↔ C). La tonalidad mostrada sigue la transposición.
- **Catálogo desde la API** (única fuente de verdad), con **búsqueda por fragmento de letra** (FTS del backend) y filtro local instantáneo; si no hay red cae a lo local.
- **Dos formatos de canto** (los parsea el cliente desde `bodyRaw`): nativo con frontmatter YAML y **laCuerda.net** real.
- **Auth + RBAC**: login por cookies httpOnly; la UI se gatea por permisos (crear/editar/eliminar cantos, gestión de usuarios).
- **Repertorios** (Misa / Adoración / en blanco) con modo presentación.
- **PWA instalable y offline**: Service Worker (Workbox), caché del catálogo y cantos en IndexedDB. El aviso de instalación se puede cerrar y no vuelve a molestar.
- **Mobile-first** (360px), tema claro/oscuro, accesible (skip-link, focus-visible, ARIA, `prefers-reduced-motion`).

## Stack

Vue 3 (`<script setup>`) · Vite · Pinia · Vue Router · IndexedDB (`idb`) · `vite-plugin-pwa` · Vitest · oxlint · Prettier.

## Desarrollo

Con Docker (recomendado; requiere la API en :3000 → `cd ../cantoral-back && make up`):

```bash
make up      # Vite con HMR en http://localhost:5173 (crea .env si falta; npm ci solo si cambió el lock)
make logs    # sigue los logs
make help    # down, restart, build, lint, test, sh, clean
```

Sin Docker:

```bash
cp .env.example .env   # VITE_API_URL=http://localhost:3000/api/v1
npm install
npm run dev            # http://localhost:5173 (requiere el backend en :3000)
npm test               # Vitest
npm run lint           # oxlint
npm run format:check   # prettier
npm run build          # dist/
npm run preview        # sirve dist/ en :4173 (útil para validar el service worker)
```

Los E2E se ejecutan con el **MCP de Playwright** desde el agente (ver `tests/e2e/scenarios.md`).

## Estructura

```
src/
├── services/    # apiClient, songRepository (IndexedDB), chordEngine/, parsers/
├── composables/ # useTranspose, useSearch, useTheme, useInstallPrompt, useOfflineManager…
├── stores/      # Pinia: auth, songs, users, repertoires, categories, offline, preferences
├── components/  # atoms/ molecules/ organisms/ (Atomic Design)
└── views/       # Home, SongDetail, SongEditor, UsersAdmin, Repertoires*, Offline, Settings…
```

## Despliegue

Imagen de producción (`Dockerfile`: build con Node → nginx) detrás de un **Traefik compartido** del
server, **en el mismo host que la API** (`/` → front, `/api` → backend; el front se compila con
`VITE_API_URL=/api/v1`, así no hay CORS y las cookies `SameSite=Strict` funcionan).

- Archivos: `compose.prod.yml` · overlays de routing `compose.ip.yml` / `compose.tls.yml` · `.env.prod.example` · `deploy.sh`.
- **Feature flag `ENABLE_TLS`** (`.env`): `false` (por defecto) = sin dominio, HTTP por IP; `true` = con dominio (`SITE_HOST`), HTTPS Let's Encrypt + redirect. Mismo valor que en `cantoral-back`.
- En el server: `git clone` → `cp .env.prod.example .env` → `bash deploy.sh`. El Traefik del server y el orden de despliegue están documentados en el README de `cantoral-back`.

> El service worker (PWA/offline) solo funciona en HTTPS o `localhost`.

## Licencia

Uso personal para la parroquia.
