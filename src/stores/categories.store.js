import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../services/apiClient.js';
import { useIndexedDB, STORES } from '../composables/useIndexedDB.js';

const CACHE_KEY = 'cachedCategories';
const db = useIndexedDB();

/**
 * Categorías (único sistema de etiquetado de cantos). El backend es la fuente de verdad;
 * la última lista se cachea en IndexedDB para que filtros y autocompletar funcionen sin red.
 * Cada ítem: { id, name, slug, songCount }.
 */
export const useCategoriesStore = defineStore('categories', () => {
  const categories = ref([]);
  const loading = ref(false);
  const error = ref(null);

  async function load() {
    loading.value = true;
    error.value = null;
    try {
      const data = await api.get('/categories');
      categories.value = data.categories ?? [];
      db.put(STORES.preferences, categories.value, CACHE_KEY).catch(() => {});
    } catch {
      const cached = await db.get(STORES.preferences, CACHE_KEY).catch(() => null);
      if (cached?.length) categories.value = cached;
      else error.value = 'No se pudieron cargar las categorías.';
    } finally {
      loading.value = false;
    }
  }

  // Las mutaciones relanzan el error (con el mensaje del backend) para que la vista lo muestre.
  async function create(name) {
    await api.post('/categories', { name });
    await load();
  }
  async function rename(id, name) {
    await api.patch(`/categories/${id}`, { name });
    await load();
  }
  async function remove(id) {
    await api.del(`/categories/${id}`);
    await load();
  }

  return { categories, loading, error, load, create, rename, remove };
});
