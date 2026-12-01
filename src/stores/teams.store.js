import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import * as teamsApi from '../services/teamsApi.js';
import { ApiError } from '../services/apiClient.js';
import { isNetworkError, OFFLINE_MESSAGE } from '../services/repertoireRemote.js';
import { useAuthStore } from './auth.store.js';
import { useRepertoiresStore } from './repertoires.store.js';

const MSG_LOAD = 'No se pudieron cargar tus equipos. Revisa tu conexión.';
const MSG_FAILED = 'No se pudo completar la acción.';

/** Orden de los roles al listar equipos: primero los que creaste. */
const ROLE_ORDER = { owner: 0, editor: 1, viewer: 2 };

/**
 * Equipos de música. A diferencia de los repertorios, las escrituras son PESIMISTAS: se espera la respuesta
 * del servidor y luego se recarga el detalle (son poco frecuentes y así no hay nada que deshacer). Sin
 * conexión se ve la última copia y las escrituras se rechazan antes de intentarlas.
 */
export const useTeamsStore = defineStore('teams', () => {
  const auth = useAuthStore();

  const teams = ref([]);
  const current = ref(null); // detalle del equipo abierto
  const loaded = ref(false);
  const offline = ref(false);
  const loadError = ref('');
  const actionError = ref('');
  const busy = ref(false);

  const sorted = computed(() =>
    [...teams.value].sort(
      (a, b) =>
        ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    )
  );

  function messageFor(err) {
    if (isNetworkError(err)) return OFFLINE_MESSAGE;
    if (err instanceof ApiError) {
      if (Array.isArray(err.details) && err.details.length) {
        return err.details.map((d) => d.message).join(' ');
      }
      return err.message || MSG_FAILED;
    }
    return MSG_FAILED;
  }

  async function load() {
    await auth.ensureLoaded();
    loadError.value = '';
    if (!auth.isAuthenticated) {
      teams.value = [];
      loaded.value = true;
      return;
    }
    try {
      const res = await teamsApi.listTeams(auth.user.id);
      teams.value = res.teams;
      offline.value = res.offline;
    } catch (err) {
      teams.value = [];
      loadError.value = MSG_LOAD;
      offline.value = isNetworkError(err);
    } finally {
      loaded.value = true;
    }
  }

  /** Abre un equipo. Devuelve el detalle, o null si no existe, no eres parte o no hay red ni copia. */
  async function fetchTeam(id) {
    await auth.ensureLoaded();
    loadError.value = '';
    if (!auth.isAuthenticated) return null;
    try {
      const res = await teamsApi.getTeam(auth.user.id, id);
      current.value = res.team;
      offline.value = res.offline;
      return res.team;
    } catch (err) {
      current.value = null;
      if (!(err instanceof ApiError && err.status === 404)) loadError.value = MSG_LOAD;
      offline.value = isNetworkError(err);
      return null;
    }
  }

  // Al iniciar o cerrar sesión se vacía todo y se borra la copia del usuario anterior.
  watch(
    () => auth.user?.id,
    (id, prev) => {
      if (id === prev) return;
      if (prev != null) teamsApi.clearCache(prev);
      teams.value = [];
      current.value = null;
      loaded.value = false;
      actionError.value = '';
    }
  );

  /** Ejecuta una escritura: marca ocupado, captura el error en `actionError` y lo relanza. */
  async function act(fn) {
    actionError.value = '';
    busy.value = true;
    try {
      return await fn();
    } catch (err) {
      actionError.value = messageFor(err);
      throw err;
    } finally {
      busy.value = false;
    }
  }

  const refreshCurrent = async (id) => {
    await fetchTeam(id);
  };

  async function createTeam(name) {
    const team = await act(() => teamsApi.createTeam(name));
    await load();
    return team;
  }

  async function renameTeam(id, name) {
    await act(() => teamsApi.renameTeam(id, name));
    await refreshCurrent(id);
  }

  async function deleteTeam(id) {
    await act(() => teamsApi.deleteTeam(id));
    current.value = null;
    teams.value = teams.value.filter((t) => t.id !== id);
  }

  async function addMember(id, member) {
    await act(() => teamsApi.addMember(id, member));
    await refreshCurrent(id);
  }

  async function setMemberRole(id, userId, role) {
    await act(() => teamsApi.setMemberRole(id, userId, role));
    await refreshCurrent(id);
  }

  async function removeMember(id, userId) {
    await act(() => teamsApi.removeMember(id, userId));
    await refreshCurrent(id);
  }

  /**
   * Salir de un equipo (un miembro que no es el creador). NO limpia `current`: quien llama (el sheet de miembros,
   * hijo de la vista del equipo) debe seguir montado para poder navegar después; si no, se quedaría en una
   * pantalla vacía.
   */
  async function leave(id) {
    await act(() => teamsApi.removeMember(id, auth.user.id));
    teams.value = teams.value.filter((t) => t.id !== id);
  }

  /** Vincula un repertorio propio; si se eligió un tiempo, lo refleja en el repertorio ya cargado. */
  async function addRepertoire(id, { repertoireId, liturgicalSeason }) {
    const saved = await act(() => teamsApi.addRepertoire(id, { repertoireId, liturgicalSeason }));
    useRepertoiresStore().applyServerChange(saved.id, {
      liturgicalSeason: saved.liturgicalSeason,
      version: saved.version,
    });
    await refreshCurrent(id);
  }

  async function removeRepertoire(id, repertoireId) {
    await act(() => teamsApi.removeRepertoire(id, repertoireId));
    await refreshCurrent(id);
  }

  return {
    teams,
    sorted,
    current,
    loaded,
    offline,
    loadError,
    actionError,
    busy,
    load,
    fetchTeam,
    createTeam,
    renameTeam,
    deleteTeam,
    addMember,
    setMemberRole,
    removeMember,
    leave,
    addRepertoire,
    removeRepertoire,
    dismissError: () => {
      actionError.value = '';
    },
  };
});
