# CLAUDE.md — cantoral-front (Cantoral PWA)

Cliente PWA del Cantoral. Contexto global y cómo levantar todo en `../CLAUDE.md`. Remoto: `bsperezb/cantoral-pwa`.
**Bitácora y backlog priorizado: `PLAN.md`** (gitignored; manda la sección fechada más reciente).

## Stack (no negociable)
- **Vue 3** (`<script setup>`), **Vite**, **Pinia**, **Vue Router 4**, JS ES2022+ **sin TypeScript**, **sin frameworks CSS** (CSS nativo + variables).
- **PWA**: `vite-plugin-pwa` (Workbox, `autoUpdate`). **Persistencia**: IndexedDB vía `idb` (no Cache API para cantos).
- **Lint**: `oxlint` (no ESLint). **Format**: Prettier. **Tests**: Vitest + Playwright MCP interactivo.

## Arquitectura
- Atomic Design: `components/{atoms,molecules,organisms}` → `views/`. Componente nuevo en el nivel más bajo que lo justifique.
- **Datos**: el catálogo viene de la **API** (`stores/songs.store.js`: lista `GET /songs`, detalle `GET /songs/:slug`). Ya no hay `.song` estáticos (`public/songs/` y el script del manifest se eliminaron) ni `songLoader`. Caché offline: manifest en IndexedDB (`preferences.cachedSongsManifest`) + cantos vía `services/songRepository.js` (parseados en cliente desde `bodyRaw`; `getSong` compara hash). **Al guardar en IndexedDB usa el array CRUDO, no el proxy reactivo** (DataCloneError).
- **Auth**: `stores/auth.store.js` + `services/apiClient.js` (cookies httpOnly, `credentials:include`, auto-refresh en 401). Login por modal. UI gateada con `auth.can(permiso)`; rutas con `meta.requiresPermission` + `auth.ensureLoaded()` en el guard. El RBAC real lo impone el servidor.
- **Stores**: `auth`, `songs`, `users` (guarda el id y deriva la fila con `computed`; pasar el objeto deja props obsoletos), `repertoires`, `categories`, `offline`, `preferences`.
- **Búsqueda**: `composables/useSearch.js` = filtro local instantáneo + FTS remota por letra (debounce 300 ms, ≥3 chars), con caída silenciosa a local si no hay red.
- **Repertorios**: dos backends según la sesión, elegidos en `stores/repertoires.store.js` (`auth.isAuthenticated`). **Anónimo** → dispositivo (`services/repertoireStorage.js`: IndexedDB en PWA instalada, sessionStorage en navegador), como siempre. **Con sesión** → la cuenta (`services/repertoireRemote.js` ↔ `/repertoires`; mapeo API↔UI con fechas en ms y `version`; copia sin conexión en `preferences` clave `cachedRepertoires:<userId>`, sin tocar `DB_VERSION`; se borra al cerrar sesión). Plantillas en `repertoireTemplates.js`. Rutas `/repertorios[/:id/editar|presentar]`. Reglas del store que NO se deben romper:
  - `load()` hace `await auth.ensureLoaded()` primero (si no, un deep link a `/repertorios/:id/editar` cargaría lo local y redirigiría). Un `watch` sobre `auth.user?.id` recarga al iniciar/cerrar sesión (la primera resolución al abrir la app no recarga: `load()` ya la espera).
  - Cada mutación guarda el repertorio ENTERO. En cuenta, los guardados van **en cola por repertorio y fusionados** (uno en vuelo + como mucho uno en espera, que lee el estado más reciente al arrancar) y se adopta la `version` de cada respuesta: sin eso, dos clics rápidos darían 409 contra uno mismo. Tras guardar solo se fusionan `version` y `updatedAt`.
  - **Fallo = volver al último estado confirmado**: 409 → se adopta `details.current` y se avisa; otro error → recarga del servidor/caché; sin red → la mutación se rechaza ANTES de tocar nada (`guardWrite`, solo lectura con aviso). `create` remoto fallido se quita y relanza; `remove` fallido se restaura. Los avisos salen en `molecules/RepertoireNotices.vue`.
  - IndexedDB no clona proxies de Vue: al persistir (local o caché) se pasa una copia plana (`plain()`).
  - Los ids de repertorio y momento deben ser **UUID v4 válidos** (`services/uuid.js#newId`; el servidor y la BD los exigen). `importLocal` re-genera los ids antiguos que no lo sean, descarta slugs no publicados/ausentes del catálogo y sube uno a uno (un 409 cuenta como ya subido).
  - El buscador de cantos solo recibe cantos `published` (el catálogo con sesión trae borradores ajenos y el servidor los rechaza).
- **Tiempo litúrgico** (opcional, un valor por repertorio): catálogo fijo en `services/liturgicalSeasons.js` (los slugs deben coincidir con `cantoral-back/src/constants/liturgicalSeasons.js`), selector nativo en el editor y `atoms/SeasonChip.vue` (punto + nombre SIEMPRE, el color nunca va solo). Colores en `_variables.css` como `--season-<slug>-dot|ink` (claro, oscuro y oscuro automático); `tests/unit/liturgicalSeasons.test.js` verifica el contraste ≥ 4,5:1 leyendo el CSS real.
- **Aviso de instalación**: `useInstallPrompt` (`installable`, `promptInstall`, `dismiss`); el banner de `App.vue` es `fixed` abajo y puede tapar acciones, por eso se puede cerrar y se recuerda (`localStorage cantoral-install-dismissed`).
- **Shell**: `AppDrawer.vue` (drawer en móvil, sidebar ≥900px), tema claro por defecto con toggle (`useTheme.js`, `data-theme` en `<html>`, anti-FOUC en `index.html`). Vistas admin: `/usuarios` (`users:manage`), editor de canto (`songs:create|edit`).
- `molecules/BottomSheet.vue` es el sheet genérico y lo usan `SongPickerSheet` y `SongQuickRecordSheet`. **Buscador de cantos del repertorio** (`SongPickerSheet`): texto + filtro por categorías con `CategoryMultiSelect` (unión: un canto pasa si tiene AL MENOS UNA de las elegidas), todo en cliente sobre el manifest; la lógica pura está en `services/songFilter.js` (`filterSongs`). Solo ofrece categorías con cantos; recibe `categories` por prop (la vista las carga). `CategoryMultiSelect` detiene Escape solo con su lista visible, para no cerrar el sheet que lo contiene.
- **Texto sin acentos**: usa SIEMPRE `services/text.js#normalize` (minúsculas + sin diacríticos con `\p{M}`); no copies la función. `slugify` del parser es otra cosa.

## Categorías, tono y editor
- **Categorías = único etiquetado** (`stores/categories.store.js` ↔ `/categories`, caché en IndexedDB). El manifest trae `tags` (nombres, para mostrar) y `categories` (slugs, para filtrar). Pestaña `/categorias` según permiso: con `categories:manage` → `CategoryAdminPanel` (crear/renombrar/eliminar + interruptor Visible/Oculta; carga `scope=all`); resto/anónimos → `CategoryCards` (2 por fila en móvil, solo visibles) → `/categorias/:slug` (`CategorySongsView`, cantos de la categoría; "Volver" regresa con `?cat=`). El Home NO tiene chips de filtro (se retomarán en una 2.ª etapa). El editor de cantos carga `scope=all`.
- **Editor** (`SongEditorView`): título* y tono* obligatorios, artista y categorías opcionales; el cuerpo (textarea) es solo letra+acordes. `services/songDocument.js` separa/recompone el frontmatter nativo (conserva capo/author…); los cantos laCuerda se guardan con su texto original y los metadatos del formulario mandan (el servidor y `songRepository.save` los aplican por encima de lo parseado).
- **Tono**: canónico inglés (`C#m`), selector `KeySelector` (nota + alteración + modo), se muestra según la notación (`services/songKey.js`).
- **Referencia del canto**: `SongMediaFields` (editor) = enlace de YouTube + audio (`Grabar con el celular` = `<input type=file accept=audio/* capture>`, funciona por HTTP; `Elegir archivo`); el archivo se sube DESPUÉS de guardar el canto (`api.upload` → `PUT /songs/:id/audio`; si falla en un canto nuevo se abre su edición con aviso). Detalle: barra compacta arriba con botón "Escuchar en YouTube" (`target=_blank rel="noopener noreferrer"`, sin iframe) y `<audio preload="none">`. **Micrófono dentro de la app** (exige HTTPS; `services/micSupport.js` → `isMicSupported()`): `molecules/AudioRecorder.vue` (`MediaRecorder` mono 32 kbps, máx. 6 min; emite `recorded(File)` y `recording-change`) se usa en el editor y en `organisms/SongQuickRecordSheet.vue` (grabar → escuchar → Guardar/Descartar, sube con `api.upload` y NO pierde la grabación si falla). El detalle del canto muestra "Grabar audio" solo si `canManageSongMedia(auth, extra.createdById)` (`services/songPermissions.js`: `songs:edit`, o `songs:create` sobre canto propio; el servidor revalida). El id del canto llega de la API como TEXTO (BIGINT): los props que lo reciban deben admitir `String`.
- Pie del canto: "Creado por …" para todos; historial de ediciones solo con `songs:audit`. Cerrar sesión (`useLogout`) siempre navega al Home.

## Formato de cantos (parser en cliente)
`services/parsers/`: `FormatDetector` (`---` → nativo; `====`/`| ARTISTA:` → laCuerda; fallback laCuerda heurístico), `NativeParser`, `LaCuerdaParser` (formato REAL de laCuerda.net, ver `EJEMPLO_LACUERDA.TXT`; secciones en MAYÚSCULAS sin corchetes, `INTRO:` inline, footer legal descartado). El backend tiene su propio parser portado (CommonJS) para indexar; los dos deben coincidir.

## Motor de acordes (`services/chordEngine/`)
`ChordDetector.parseChord`, `ChordTransposer.transposeChord(chord, semitones, {targetKey})`, `NotationConverter.convertChord(chord,'latin'|'english')` (idempotente). **Si `semitones === 0` devuelve el acorde original** (preserva bemoles). Cambios al parser/detector → añade caso en `tests/unit/`.

## Comandos
```bash
make up | logs | lint | test | build   # entorno dev en Docker con HMR (`make help`); necesita la API: ../cantoral-back → make up
npm run dev       # sin Docker: :5173 (regenera iconos PNG). Requiere el back en :3000
npm run build     # dist/
npm run preview   # :4173, build real con service worker (validar PWA/offline)
npm test | npm run lint | npm run format:check     # antes de cada commit
```
Env: `VITE_API_URL` (en `.env`, gitignored).

## Testing UI
Playwright MCP contra `npm run dev` o `preview`: viewport 360×740 + desktop, claro/oscuro, screenshot si el cambio es visual. Escenarios en `tests/e2e/scenarios.md`. PWA: comprobar `navigator.serviceWorker.controller` y `link[rel=manifest]`. Usa la skill `ui-ux-pro-max` al tocar componentes visuales.

## PWA / deploy
Chrome Android exige iconos **PNG** (`scripts/build-icons.js` los genera desde `icon.svg` en predev/prebuild). La app vive en la raíz `/` (ya no hay GitHub Pages ni `base` por sub-path). El service worker excluye `/api/` del fallback SPA.

**Producción**: `Dockerfile` (Node build → nginx, `VITE_API_URL=/api/v1` relativa) detrás de un Traefik compartido del server, MISMO host que la API (`/` front, `/api` back → sin CORS, cookies `SameSite=Strict`). `compose.prod.yml` (proyecto `cantoral-front-prod`) + overlay de routing por el flag **`ENABLE_TLS`**: `false` → `compose.ip.yml` (sin dominio, HTTP por IP, temporal), `true` → `compose.tls.yml` (dominio `SITE_HOST` + Let's Encrypt + redirect). `deploy.sh` = `git pull` + `compose up -d --build`. Mismo flag/host que `cantoral-back` (guía completa en su `README.md`).

**CI/CD** (`.github/workflows/ci-cd.yml`, desde 2026-11-30): en cada push a cualquier rama corre `lint` + `format:check` + `test` + `build`; **un push a `main` despliega** si todo pasa (job `deploy`: SSH a `root@173.212.213.114` con una llave EXCLUSIVA de este repo y luego comprueba `/` y `/api/v1/health`). Secret `SSH_KEY_PROD`; variables `SSH_HOST_PROD`, `SSH_USER_PROD`, `SSH_KNOWN_HOSTS_PROD` (host fijado, huella verificada contra el `known_hosts` del user), `SITE_URL`. En el server la llave está en `/root/.ssh/authorized_keys` como `restrict,command="cd /root/apps/cantoral-front && bash deploy.sh"`: solo puede lanzar ese `deploy.sh` (el comando que envía el workflow se ignora). Relanzar a mano: Actions → CI/CD → *Run workflow* sobre `main`. Rotar la llave: generar otra `ssh-keygen -t ed25519`, reemplazar la línea `github-ci-cantoral-front@contabo` del server y `gh secret set SSH_KEY_PROD`. Si un push de workflows por HTTPS falla por el scope `workflow` del token de `gh`: `gh auth refresh -s workflow`, o empujar por SSH.

## Convenciones
`PascalCase.vue` · `useCamelCase.js` · `*.store.js` · eventos `kebab-case` · CSS BEM suave scoped · Conventional Commits **sin** `Co-Authored-By`. Al eliminar algo, elimínalo del todo (sin `// removed` ni re-exports).

## Definition of Done
Tests (lógica) o Playwright (UI) · oxlint 0 warnings · prettier limpio · OK a 360px · accesible por teclado (targets ≥44px, ARIA) · estados empty/loading/error.

## Evitar
ESLint · TypeScript · Tailwind/Bootstrap · SVG único en el manifest · rutas absolutas `/` en fetch · cachear cantos en Cache API · normalizar acordes cuando `semitones===0`.
