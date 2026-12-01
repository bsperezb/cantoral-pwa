import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import * as local from '../services/repertoireStorage.js';
import * as remote from '../services/repertoireRemote.js';
import { ApiError } from '../services/apiClient.js';
import { getTemplate, TEMPLATES } from '../services/repertoireTemplates.js';
import { newId, isUuid } from '../services/uuid.js';
import { useAuthStore } from './auth.store.js';

const MSG_CONFLICT = 'Otra persona modificó este repertorio; se cargó la versión más reciente.';
const MSG_FAILED = 'No se pudo guardar.';
const MSG_RESTORED = 'Se restauró la última versión guardada.';
const MSG_LOAD = 'No se pudieron cargar tus repertorios. Revisa tu conexión.';
const MSG_READONLY = 'Solo tienes permiso de lectura en este repertorio.';
const MSG_NOT_OWNER = 'Solo su dueño puede eliminar este repertorio.';
const DISMISS_KEY = 'cantoral.importDismissed';

const now = () => Date.now();
/** Copia sin proxies reactivos: IndexedDB no puede clonar un Proxy de Vue. */
const plain = (v) => JSON.parse(JSON.stringify(v));

const buildMoment = (title) => ({ id: newId(), title, songIds: [] });

function readDismissed() {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Prepara un repertorio LOCAL para subirlo: el servidor exige UUID válidos (los ids de HTTP-por-IP antiguos
 * pueden no serlo), solo cantos publicados que existan en el catálogo, y respeta sus límites.
 */
function sanitizeLocal(l, publishedSlugs) {
  return {
    id: isUuid(l.id) ? l.id : newId(),
    name: String(l.name || 'Repertorio').slice(0, 120),
    templateType: TEMPLATES[l.templateType] ? l.templateType : 'blank',
    liturgicalSeason: null,
    moments: (l.moments ?? []).slice(0, 30).map((m) => ({
      id: isUuid(m.id) ? m.id : newId(),
      title: String(m.title || 'Momento').slice(0, 80),
      songIds: (m.songIds ?? []).filter((s) => publishedSlugs.has(s)).slice(0, 50),
    })),
  };
}

export const useRepertoiresStore = defineStore('repertoires', () => {
  const auth = useAuthStore();

  const items = ref([]); // los PROPIOS (los de "Mis repertorios")
  const shared = ref([]); // ajenos abiertos desde un equipo (access editor|viewer); nunca en `sorted`
  const loaded = ref(false);
  const offline = ref(false); // true = lo que se ve viene de la copia local y no se puede editar
  const loadError = ref('');
  const saveError = ref('');
  const localPending = ref(0); // repertorios que siguen en ESTE dispositivo (candidatos a subir)
  const importing = ref(false);
  const importDismissed = ref(readDismissed());
  // Guardados remotos por repertorio (id → { current, waiting }); ver `persistRemote`.
  const saves = new Map();

  const inAccount = computed(() => auth.isAuthenticated);
  const storageMode = computed(() => (inAccount.value ? 'account' : local.getStorageMode()));
  const showImport = computed(
    () => inAccount.value && localPending.value > 0 && !importDismissed.value
  );
  const sorted = computed(() => [...items.value].sort((a, b) => b.updatedAt - a.updatedAt));

  function getById(id) {
    return items.value.find((r) => r.id === id) ?? shared.value.find((r) => r.id === id);
  }
  const isShared = (id) => shared.value.some((r) => r.id === id);
  const touch = (rep) => {
    rep.updatedAt = now();
  };
  const cacheNow = () => {
    if (inAccount.value && auth.user) remote.cacheItems(auth.user.id, items.value);
  };

  function replaceItem(rep) {
    const i = items.value.findIndex((r) => r.id === rep.id);
    if (i >= 0) {
      items.value[i] = rep;
      return;
    }
    const j = shared.value.findIndex((r) => r.id === rep.id);
    if (j >= 0) shared.value[j] = rep;
    else if (rep.access && rep.access !== 'owner') shared.value.push(rep);
    else items.value.push(rep);
  }

  /** Texto para el usuario según el error (sin red, validación del servidor o genérico). */
  function messageFor(err) {
    if (remote.isNetworkError(err)) return remote.OFFLINE_MESSAGE;
    if (err instanceof ApiError) {
      if (Array.isArray(err.details) && err.details.length) {
        return err.details.map((d) => d.message).join(' ');
      }
      return err.message || MSG_FAILED;
    }
    return MSG_FAILED;
  }

  // ---- Carga ----

  async function refreshLocalPending() {
    if (!auth.isAuthenticated) {
      localPending.value = 0;
      return;
    }
    try {
      localPending.value = (await local.loadAll()).length;
    } catch {
      localPending.value = 0;
    }
  }

  /**
   * Carga los repertorios: de la cuenta si hay sesión, del dispositivo si no. Espera primero a conocer la
   * sesión (si no, un deep link a /repertorios/:id/editar cargaría los locales y redirigiría antes de tiempo).
   */
  async function load() {
    await auth.ensureLoaded();
    loadError.value = '';
    try {
      if (auth.isAuthenticated) {
        const res = await remote.loadAll(auth.user.id);
        items.value = res.items;
        offline.value = res.offline;
      } else {
        items.value = await local.loadAll();
        offline.value = false;
      }
    } catch (err) {
      items.value = [];
      loadError.value = MSG_LOAD;
      offline.value = remote.isNetworkError(err);
    } finally {
      loaded.value = true;
    }
    await refreshLocalPending();
  }

  // Al iniciar o cerrar sesión (o cambiar de usuario) se vacía y se vuelve a cargar; al salir de una cuenta se
  // borra su copia sin conexión (privacidad en equipos compartidos).
  watch(
    () => auth.user?.id,
    async (id, prev) => {
      if (id === prev) return;
      if (prev != null) remote.clearCache(prev);
      // Primera resolución de la sesión al abrir la app: `load()` ya la espera, no hay nada que recargar.
      if (!loaded.value && prev == null) return;
      items.value = [];
      shared.value = [];
      loaded.value = false;
      saves.clear();
      saveError.value = '';
      await load();
    }
  );

  // Al volver la red, si lo que se ve es la copia local, se recarga de la cuenta.
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (inAccount.value && loaded.value && offline.value) load();
    });
  }

  // ---- Guardado ----

  /**
   * Antes de TOCAR nada: sin conexión, una cuenta es de solo lectura; un repertorio ajeno con acceso de
   * lectura también, y solo su dueño puede borrarlo (`ownerOnly`).
   */
  function guardWrite(id, { ownerOnly = false } = {}) {
    if (inAccount.value && (offline.value || remote.isOffline())) {
      saveError.value = remote.OFFLINE_MESSAGE;
      return false;
    }
    const access = id ? getById(id)?.access : null;
    if (access === 'viewer' || (ownerOnly && access && access !== 'owner')) {
      saveError.value = access === 'viewer' ? MSG_READONLY : MSG_NOT_OWNER;
      return false;
    }
    saveError.value = '';
    return true;
  }

  async function reloadSilently() {
    if (!auth.user) return;
    try {
      const res = await remote.loadAll(auth.user.id);
      items.value = res.items;
      offline.value = res.offline;
    } catch (err) {
      if (remote.isNetworkError(err)) offline.value = true;
    }
  }

  /** Un guardado falló: se vuelve al último estado CONFIRMADO por el servidor y se avisa. */
  async function recover(err, id) {
    if (err instanceof ApiError && err.status === 409 && err.details?.current) {
      const current = remote.fromApi(err.details.current);
      current.sharedTeams = getById(current.id)?.sharedTeams ?? 0; // la respuesta del PUT no lo trae
      replaceItem(current);
      cacheNow();
      if (isShared(current.id) && auth.user) remote.cacheShared(auth.user.id, plain(current));
      saveError.value = MSG_CONFLICT;
      return;
    }
    if (remote.isNetworkError(err)) offline.value = true;
    if (id && isShared(id)) await fetchOne(id, { refresh: true, force: true });
    else await reloadSilently();
    const base = messageFor(err);
    saveError.value = base === remote.OFFLINE_MESSAGE ? base : `${base} ${MSG_RESTORED}`;
  }

  // Cada mutación guarda el repertorio ENTERO. Con control de versión, dos guardados a la vez se pisarían
  // (409 contra uno mismo), así que por repertorio: uno en vuelo y, como mucho, UNO en espera. Una mutación que
  // llega con otro en espera se apoya en él (lee el estado más reciente cuando arranca), de modo que una
  // ráfaga de clics hace pocas peticiones y siempre con la `version` de la respuesta anterior.
  function persistRemote(id) {
    let s = saves.get(id);
    if (!s) {
      s = { current: Promise.resolve(), waiting: null };
      saves.set(id, s);
    }
    if (s.waiting) return s.waiting;

    const task = async () => {
      s.waiting = null; // arranca ya: lo que llegue desde ahora encola otro guardado
      const rep = getById(id);
      if (!rep) return true; // se borró mientras tanto
      try {
        const saved = await remote.saveOne(plain(rep));
        rep.version = saved.version;
        rep.updatedAt = saved.updatedAt;
        cacheNow();
        if (isShared(id) && auth.user) remote.cacheShared(auth.user.id, plain(rep));
        return true;
      } catch (err) {
        await recover(err, id);
        return false;
      }
    };
    const p = s.current.then(task); // `task` captura todo: nunca rechaza
    s.waiting = p;
    s.current = p;
    p.finally(() => {
      if (s.current === p) saves.delete(id);
    });
    return p;
  }

  async function persist(rep) {
    if (!inAccount.value) {
      await local.saveOne(plain(rep));
      return true;
    }
    return persistRemote(rep.id);
  }

  // ---- Operaciones (misma interfaz de siempre) ----

  async function create({ name, templateType, liturgicalSeason = null }) {
    if (!guardWrite()) throw new Error(saveError.value);
    const template = getTemplate(templateType);
    const ts = now();
    items.value.push({
      id: newId(),
      name: name?.trim() || 'Nuevo repertorio',
      templateType: template.id,
      liturgicalSeason,
      moments: template.moments.map(buildMoment),
      createdAt: ts,
      updatedAt: ts,
    });
    const rep = items.value[items.value.length - 1]; // el proxy reactivo, no el objeto crudo
    if (inAccount.value) {
      try {
        const saved = await remote.saveOne(plain(rep));
        Object.assign(rep, saved);
        cacheNow();
      } catch (err) {
        items.value = items.value.filter((r) => r.id !== rep.id);
        saveError.value = messageFor(err);
        throw err;
      }
    } else {
      await local.saveOne(plain(rep));
    }
    return rep;
  }

  async function update(id, patch) {
    if (!guardWrite(id)) return null;
    const rep = getById(id);
    if (!rep) return null;
    Object.assign(rep, patch);
    touch(rep);
    await persist(rep);
    return rep;
  }

  async function remove(id) {
    if (!guardWrite(id, { ownerOnly: true })) return;
    const before = items.value;
    items.value = items.value.filter((r) => r.id !== id);
    if (!inAccount.value) {
      await local.deleteOne(id);
      return;
    }
    try {
      await remote.deleteOne(id);
      cacheNow();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        cacheNow(); // ya no existía en el servidor: queda borrado igualmente
        return;
      }
      items.value = before;
      saveError.value = messageFor(err);
    }
  }

  async function addMoment(repId, title = 'Momento') {
    if (!guardWrite(repId)) return null;
    const rep = getById(repId);
    if (!rep) return null;
    const moment = buildMoment(title);
    rep.moments.push(moment);
    touch(rep);
    await persist(rep);
    return moment;
  }

  async function updateMoment(repId, momentId, patch) {
    if (!guardWrite(repId)) return null;
    const rep = getById(repId);
    const moment = rep?.moments.find((m) => m.id === momentId);
    if (!moment) return null;
    Object.assign(moment, patch);
    touch(rep);
    await persist(rep);
    return moment;
  }

  async function removeMoment(repId, momentId) {
    if (!guardWrite(repId)) return;
    const rep = getById(repId);
    if (!rep) return;
    rep.moments = rep.moments.filter((m) => m.id !== momentId);
    touch(rep);
    await persist(rep);
  }

  async function moveMoment(repId, momentId, direction) {
    if (!guardWrite(repId)) return;
    const rep = getById(repId);
    if (!rep) return;
    const i = rep.moments.findIndex((m) => m.id === momentId);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= rep.moments.length) return;
    [rep.moments[i], rep.moments[j]] = [rep.moments[j], rep.moments[i]];
    touch(rep);
    await persist(rep);
  }

  async function addSongToMoment(repId, momentId, songId) {
    if (!guardWrite(repId)) return;
    const rep = getById(repId);
    const moment = rep?.moments.find((m) => m.id === momentId);
    if (!moment) return;
    if (moment.songIds.includes(songId)) return;
    moment.songIds.push(songId);
    touch(rep);
    await persist(rep);
  }

  async function removeSongFromMoment(repId, momentId, songId) {
    if (!guardWrite(repId)) return;
    const rep = getById(repId);
    const moment = rep?.moments.find((m) => m.id === momentId);
    if (!moment) return;
    moment.songIds = moment.songIds.filter((id) => id !== songId);
    touch(rep);
    await persist(rep);
  }

  async function moveSongInMoment(repId, momentId, songId, direction) {
    if (!guardWrite(repId)) return;
    const rep = getById(repId);
    const moment = rep?.moments.find((m) => m.id === momentId);
    if (!moment) return;
    const i = moment.songIds.indexOf(songId);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= moment.songIds.length) return;
    [moment.songIds[i], moment.songIds[j]] = [moment.songIds[j], moment.songIds[i]];
    touch(rep);
    await persist(rep);
  }

  /**
   * Trae UN repertorio de la cuenta, propio o compartido por un equipo (para abrirlo desde un enlace o desde
   * `/equipos`). Si ya está cargado lo devuelve tal cual; con `refresh` lo vuelve a pedir (para ver lo último
   * que guardó otra persona), salvo que haya un guardado propio en curso (`force` lo ignora). Sin acceso o
   * sin red ni copia devuelve null.
   */
  async function fetchOne(id, { refresh = false, force = false } = {}) {
    await auth.ensureLoaded();
    const have = getById(id);
    if (have && (!refresh || (saves.has(id) && !force))) return have;
    if (!auth.isAuthenticated) return have ?? null;
    try {
      const res = await remote.loadOne(auth.user.id, id);
      if (have?.access === 'owner' || (!have && res.rep.access === 'owner')) {
        res.rep.sharedTeams = have?.sharedTeams ?? 0;
      }
      replaceItem(res.rep);
      return getById(id);
    } catch {
      return have ?? null;
    }
  }

  /** Refleja en lo cargado un cambio hecho por el servidor (p. ej. el tiempo litúrgico al vincular a un equipo). */
  function applyServerChange(id, patch) {
    const rep = getById(id);
    if (!rep) return;
    Object.assign(rep, patch);
    cacheNow();
  }

  // ---- Importar los repertorios de este dispositivo a la cuenta ----

  function dismissImport() {
    importDismissed.value = true;
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* sin sessionStorage: se recuerda solo en memoria */
    }
  }

  /**
   * Sube a la cuenta los repertorios locales, uno a uno. Un 409 (ya estaba subido) cuenta como subido. Lo
   * subido se borra del dispositivo; lo que falle se conserva y se informa. Devuelve el resumen.
   * @param {Set<string>} publishedSlugs slugs de los cantos publicados del catálogo
   */
  async function importLocal(publishedSlugs) {
    importing.value = true;
    const summary = { uploaded: 0, failed: [] };
    try {
      for (const l of await local.loadAll()) {
        try {
          await remote.saveOne(sanitizeLocal(l, publishedSlugs));
          summary.uploaded += 1;
          await local.deleteOne(l.id);
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) {
            summary.uploaded += 1;
            await local.deleteOne(l.id);
          } else {
            summary.failed.push({ name: l.name, reason: messageFor(err) });
          }
        }
      }
    } finally {
      importing.value = false;
    }
    await load(); // refresca la lista de la cuenta y el contador de pendientes
    return summary;
  }

  return {
    items,
    shared,
    sorted,
    loaded,
    offline,
    loadError,
    saveError,
    inAccount,
    storageMode,
    localPending,
    showImport,
    importing,
    load,
    getById,
    fetchOne,
    applyServerChange,
    create,
    update,
    remove,
    addMoment,
    updateMoment,
    removeMoment,
    moveMoment,
    addSongToMoment,
    removeSongFromMoment,
    moveSongInMoment,
    importLocal,
    dismissImport,
    dismissError: () => {
      saveError.value = '';
    },
  };
});
