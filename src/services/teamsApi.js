/**
 * Equipos de música (servidor). Las lecturas guardan una copia por usuario en el almacén `preferences`
 * (clave `cachedTeams:<userId>`: la lista y el último detalle de cada equipo) para ver los equipos sin
 * conexión; las escrituras exigen red y no se intentan sin ella. Un `ApiError` es una respuesta del
 * servidor (nunca se disfraza de "sin conexión").
 */
import { api } from './apiClient.js';
import { useIndexedDB, STORES } from '../composables/useIndexedDB.js';
import { OfflineError, isOffline, isNetworkError } from './repertoireRemote.js';

const db = useIndexedDB();
const cacheKey = (userId) => `cachedTeams:${userId}`;
const clone = (v) => JSON.parse(JSON.stringify(v));

async function readCache(userId) {
  try {
    return (await db.get(STORES.preferences, cacheKey(userId))) ?? { list: null, details: {} };
  } catch {
    return { list: null, details: {} };
  }
}

async function patchCache(userId, patch) {
  try {
    const cache = await readCache(userId);
    patch(cache);
    await db.put(STORES.preferences, clone(cache), cacheKey(userId));
  } catch {
    /* solo es una ayuda sin conexión */
  }
}

export const clearCache = (userId) =>
  db.delete(STORES.preferences, cacheKey(userId)).catch(() => {});

/** Lista de equipos del usuario → `{ teams, offline }` (sin red: la última copia). */
export async function listTeams(userId) {
  try {
    const { teams } = await api.get('/teams');
    patchCache(userId, (c) => (c.list = teams));
    return { teams, offline: false };
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const { list } = await readCache(userId);
    if (list) return { teams: list, offline: true };
    throw err;
  }
}

/** Detalle de un equipo → `{ team, offline }`. */
export async function getTeam(userId, id) {
  try {
    const { team } = await api.get(`/teams/${id}`);
    patchCache(userId, (c) => (c.details[id] = team));
    return { team, offline: false };
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const cached = (await readCache(userId)).details[id];
    if (cached) return { team: cached, offline: true };
    throw err;
  }
}

/** Escritura: sin red no se intenta; un fallo de `fetch` también se vuelve `OfflineError`. */
async function write(call) {
  if (isOffline()) throw new OfflineError();
  try {
    return await call();
  } catch (err) {
    if (err instanceof TypeError) throw new OfflineError();
    throw err;
  }
}

export const createTeam = (name) => write(() => api.post('/teams', { name })).then((r) => r.team);
export const renameTeam = (id, name) =>
  write(() => api.patch(`/teams/${id}`, { name })).then((r) => r.team);
export const deleteTeam = (id) => write(() => api.del(`/teams/${id}`));
export const addMember = (id, { email, role }) =>
  write(() => api.post(`/teams/${id}/members`, { email, role })).then((r) => r.member);
export const setMemberRole = (id, userId, role) =>
  write(() => api.patch(`/teams/${id}/members/${userId}`, { role })).then((r) => r.member);
export const removeMember = (id, userId) => write(() => api.del(`/teams/${id}/members/${userId}`));
export const addRepertoire = (id, { repertoireId, liturgicalSeason }) =>
  write(() =>
    api.post(`/teams/${id}/repertoires`, {
      repertoireId,
      ...(liturgicalSeason === undefined ? {} : { liturgicalSeason }),
    })
  ).then((r) => r.repertoire);
export const removeRepertoire = (id, repertoireId) =>
  write(() => api.del(`/teams/${id}/repertoires/${repertoireId}`));
