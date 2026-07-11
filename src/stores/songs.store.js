import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { createSongRepository } from '../services/songRepository.js';
import { api } from '../services/apiClient.js';
import { useIndexedDB, STORES } from '../composables/useIndexedDB.js';

const repo = createSongRepository();
const db = useIndexedDB();
const MANIFEST_KEY = 'cachedSongsManifest';

/** Normaliza un ítem de lista del backend al shape que consume la UI. */
function mapSummary(s) {
  return {
    id: s.slug, // el slug es el identificador estable en las rutas /canto/:id
    backendId: s.id,
    title: s.title,
    artist: s.artistName ?? null,
    tags: (s.tags ?? []).map((t) => (typeof t === 'string' ? t : t.slug)),
    key: s.songKey ?? null,
    status: s.status,
  };
}

export const useSongsStore = defineStore('songs', () => {
  const manifest = ref([]); // [{ id(slug), backendId, title, artist, tags[], key, status }]
  const manifestLoadedAt = ref(null);
  const loadingManifest = ref(false);
  const error = ref(null);

  async function loadManifest() {
    loadingManifest.value = true;
    error.value = null;
    try {
      const data = await api.get('/songs?limit=100');
      const mapped = (data.songs ?? []).map(mapSummary);
      manifest.value = mapped;
      manifestLoadedAt.value = new Date().toISOString();
      // Cachea el catálogo (objeto plano, no el proxy reactivo) para uso offline.
      // Best-effort: si IndexedDB falla, el catálogo igual ya se mostró.
      db.put(STORES.preferences, mapped, MANIFEST_KEY).catch(() => {});
    } catch {
      const cached = await db.get(STORES.preferences, MANIFEST_KEY);
      if (cached?.length) {
        manifest.value = cached;
      } else {
        error.value = 'No se pudo cargar el catálogo de cantos.';
      }
    } finally {
      loadingManifest.value = false;
    }
  }

  /**
   * Carga un canto por slug. Lo descarga del backend y lo cachea (parseado) en
   * IndexedDB; si no hay red, devuelve la copia cacheada (offline).
   */
  async function getSong(id) {
    try {
      const { song } = await api.get(`/songs/${encodeURIComponent(id)}`);
      return repo.save(id, song.bodyRaw, { hash: song.updatedAt, size: song.bodyRaw?.length });
    } catch {
      const cached = await repo.get(id);
      if (cached) return cached;
      throw new Error('No se pudo cargar el canto.');
    }
  }

  /**
   * Busca cantos en el backend (FTS español por título/artista/LETRA, rankeado
   * por relevancia). Lanza si no hay red: el caller decide el fallback local.
   */
  async function searchSongs(q) {
    const data = await api.get(`/songs?q=${encodeURIComponent(q)}&limit=50`);
    return (data.songs ?? []).map(mapSummary);
  }

  /** Elimina un canto del backend (requiere permiso) y refresca el catálogo. */
  async function deleteSong(id) {
    const entry = manifest.value.find((s) => s.id === id);
    await api.del(`/songs/${entry?.backendId ?? id}`);
    await repo.remove(id);
    await loadManifest();
  }

  const byId = computed(() => {
    const map = new Map();
    for (const s of manifest.value) map.set(s.id, s);
    return map;
  });

  return {
    manifest,
    manifestLoadedAt,
    loadingManifest,
    error,
    byId,
    loadManifest,
    searchSongs,
    getSong,
    deleteSong,
    repo,
  };
});
