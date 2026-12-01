import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { createSongRepository } from '../services/songRepository.js';
import { api, ApiError } from '../services/apiClient.js';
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
    // `tags` = nombres para mostrar; `categories` = slugs para filtrar (las categorías son el único etiquetado).
    tags: (s.categories ?? []).map((c) => c.name),
    categories: (s.categories ?? []).map((c) => c.slug),
    key: s.songKey ?? null,
    status: s.status,
  };
}

/** Trae TODAS las páginas del catálogo (el backend limita `limit` a 100). */
async function fetchAllSongs() {
  const all = [];
  let page = 1;
  let pages = 1;
  do {
    const data = await api.get(`/songs?limit=100&page=${page}`);
    all.push(...(data.songs ?? []));
    pages = data.pages ?? 1;
    page += 1;
  } while (page <= pages);
  return all;
}

export const useSongsStore = defineStore('songs', () => {
  const manifest = ref([]); // [{ id(slug), backendId, title, artist, tags[] (nombres), categories[] (slugs), key, status }]
  const manifestLoadedAt = ref(null);
  const loadingManifest = ref(false);
  const error = ref(null);

  async function loadManifest() {
    // Con el catálogo ya cargado se refresca en segundo plano SIN el estado "cargando": si la lista se reemplazara
    // por "Cargando cantos…" la página se encogería y al volver de un canto se perdería la posición del scroll.
    loadingManifest.value = manifest.value.length === 0;
    error.value = null;
    try {
      const mapped = (await fetchAllSongs()).map(mapSummary);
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
      return repo.save(id, song.bodyRaw, {
        hash: song.updatedAt,
        size: song.bodyRaw?.length,
        // Título/artista/tono de la BD mandan sobre lo parseado del texto (cantos laCuerda, edición por formulario).
        metadata: { title: song.title, artist: song.artistName ?? null, key: song.songKey ?? null },
        extra: {
          backendId: song.id,
          sourceFormat: song.sourceFormat,
          createdById: song.createdById ?? null,
          createdByName: song.createdByName ?? null,
          createdAt: song.createdAt ?? null,
          youtubeId: song.youtubeId ?? null,
          audio: song.audio ?? null, // { url, bytes, seconds } | null
          categories: (song.categories ?? []).map((c) => ({ name: c.name, slug: c.slug })),
        },
      });
    } catch (err) {
      // Un 404 es definitivo (canto eliminado o despublicado): no se sirve la copia vieja.
      if (err instanceof ApiError && err.status === 404) {
        await repo.remove(id);
        throw new Error('Este canto ya no está disponible.');
      }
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
    // DELETE exige el id numérico: si el catálogo no está cargado, se resuelve desde el detalle.
    const backendId =
      entry?.backendId ?? (await api.get(`/songs/${encodeURIComponent(id)}`)).song.id;
    await api.del(`/songs/${backendId}`);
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
