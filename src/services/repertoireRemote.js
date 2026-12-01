/**
 * Repertorios de la CUENTA (servidor). Misma idea que `repertoireStorage` (local), pero contra la API.
 *
 * - El mapeo API ↔ UI vive aquí: fechas ISO → milisegundos (el resto de la app ordena y formatea números)
 *   y `version` (control de concurrencia del servidor) viaja con el repertorio.
 * - Sin red se sirve la última copia local (clave por usuario en el almacén `preferences`, igual que las
 *   categorías: no hace falta subir la versión de IndexedDB). Escribir sin red NO se intenta.
 * - Un `ApiError` es una respuesta del servidor; un `TypeError` de `fetch` es un fallo de red. Nunca se
 *   confunden: un 500 no se disfraza de "sin conexión".
 */
import { api } from './apiClient.js';
import { useIndexedDB, STORES } from '../composables/useIndexedDB.js';

const db = useIndexedDB();
const cacheKey = (userId) => `cachedRepertoires:${userId}`;
// Repertorios AJENOS (de un equipo) que se abrieron: un solo objeto id → repertorio, para presentarlos sin señal.
const sharedKey = (userId) => `cachedSharedRepertoires:${userId}`;

export const OFFLINE_MESSAGE =
  'Sin conexión: para editar repertorios de tu cuenta necesitas internet.';

export class OfflineError extends Error {
  constructor() {
    super(OFFLINE_MESSAGE);
    this.name = 'OfflineError';
  }
}

/** ¿El navegador sabe que no hay red? (la API de fetch solo falla de verdad al intentar) */
export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Fallo de red: `fetch` rechaza con TypeError cuando no hay conexión (un ApiError NO lo es). */
export const isNetworkError = (err) => err instanceof TypeError || err instanceof OfflineError;

/** Respuesta de la API → objeto de la UI (fechas en ms). */
export function fromApi(dto) {
  return {
    id: dto.id,
    name: dto.name,
    templateType: dto.templateType,
    liturgicalSeason: dto.liturgicalSeason ?? null,
    version: dto.version,
    ownerId: dto.ownerId,
    access: dto.access ?? 'owner',
    sharedTeams: dto.sharedTeams ?? 0, // en cuántos equipos está (solo viene en el listado propio)
    moments: dto.moments.map((m) => ({ id: m.id, title: m.title, songIds: [...m.songIds] })),
    createdAt: Date.parse(dto.createdAt),
    updatedAt: Date.parse(dto.updatedAt),
  };
}

/** Objeto de la UI → cuerpo de la API (sin `version`, `ownerId`, `access` ni fechas: los pone el servidor). */
function toApi(rep) {
  return {
    id: rep.id,
    name: rep.name,
    templateType: rep.templateType,
    liturgicalSeason: rep.liturgicalSeason ?? null,
    moments: rep.moments.map((m) => ({ id: m.id, title: m.title, songIds: [...m.songIds] })),
  };
}

// ---- Copia local sin conexión (siempre una copia plana: IndexedDB no clona proxies reactivos) ----

/** Guarda la copia; si falla (cuota, modo privado) se ignora: es solo una ayuda sin conexión. */
export function cacheItems(userId, items) {
  return db
    .put(STORES.preferences, JSON.parse(JSON.stringify(items)), cacheKey(userId))
    .catch(() => {});
}

export function clearCache(userId) {
  return Promise.all([
    db.delete(STORES.preferences, cacheKey(userId)).catch(() => {}),
    db.delete(STORES.preferences, sharedKey(userId)).catch(() => {}),
  ]);
}

/** Guarda la copia de UN repertorio ajeno (se fusiona con las demás). */
export async function cacheShared(userId, rep) {
  try {
    const all = (await db.get(STORES.preferences, sharedKey(userId))) ?? {};
    all[rep.id] = rep;
    await db.put(STORES.preferences, JSON.parse(JSON.stringify(all)), sharedKey(userId));
  } catch {
    /* solo es una ayuda sin conexión */
  }
}

async function readCache(userId) {
  try {
    return (await db.get(STORES.preferences, cacheKey(userId))) ?? null;
  } catch {
    return null;
  }
}

// ---- Operaciones ----

/**
 * Los repertorios de la cuenta. Sin red devuelve la última copia con `offline: true`; sin red y sin copia,
 * relanza el fallo. Cualquier respuesta del servidor con error (401, 500…) se relanza tal cual.
 */
export async function loadAll(userId) {
  try {
    const { repertoires } = await api.get('/repertoires');
    const items = repertoires.map(fromApi);
    cacheItems(userId, items);
    return { items, offline: false };
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const cached = await readCache(userId);
    if (cached) return { items: cached, offline: true };
    throw err;
  }
}

/**
 * Un repertorio por id (el propio o uno compartido por un equipo). Sin red devuelve la copia guardada de uno
 * ajeno con `offline: true`. Un 404 (sin acceso o inexistente) llega como `ApiError`.
 */
export async function loadOne(userId, id) {
  try {
    const { repertoire } = await api.get(`/repertoires/${id}`);
    const rep = fromApi(repertoire);
    if (rep.access !== 'owner') cacheShared(userId, rep);
    return { rep, offline: false };
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    try {
      const cached = (await db.get(STORES.preferences, sharedKey(userId)))?.[id];
      if (cached) return { rep: cached, offline: true };
    } catch {
      /* sin copia */
    }
    throw err;
  }
}

/**
 * Crea (POST, si aún no tiene `version`) o reemplaza (PUT con la `version` conocida) un repertorio y devuelve
 * el que quedó guardado en el servidor. Un 409 llega como `ApiError` con `details.current`.
 */
export async function saveOne(rep) {
  if (isOffline()) throw new OfflineError();
  try {
    const { repertoire } =
      rep.version == null
        ? await api.post('/repertoires', toApi(rep))
        : await api.put(`/repertoires/${rep.id}`, { ...toApi(rep), version: rep.version });
    return fromApi(repertoire);
  } catch (err) {
    if (err instanceof TypeError) throw new OfflineError();
    throw err;
  }
}

export async function deleteOne(id) {
  if (isOffline()) throw new OfflineError();
  try {
    await api.del(`/repertoires/${id}`);
  } catch (err) {
    if (err instanceof TypeError) throw new OfflineError();
    throw err;
  }
}
