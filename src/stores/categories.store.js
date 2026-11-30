import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../services/apiClient.js';
import { useIndexedDB, STORES } from '../composables/useIndexedDB.js';

const db = useIndexedDB();
const cacheKey = (all) => (all ? 'cachedCategoriesAll' : 'cachedCategories');

/**
 * Categorías (único sistema de etiquetado de cantos). El backend es la fuente de verdad.
 *  - load(false): solo las VISIBLES (tarjetas para cualquier usuario).
 *  - load(true):  todas, ocultas incluidas (gestión y autocompletar del editor; exige sesión con permiso).
 * La última lista de cada alcance se cachea en IndexedDB para uso offline.
 * Cada ítem: { id, name, slug, isVisible, songCount }.
 */
export const useCategoriesStore = defineStore('categories', () => {
  const categories = ref([]);
  const loading = ref(false);
  const error = ref(null);
  const scopeAll = ref(false); // alcance de la última carga (las mutaciones recargan con el mismo)

  async function load(all = false) {
    scopeAll.value = all;
    loading.value = true;
    error.value = null;
    try {
      const data = await api.get(all ? '/categories?scope=all' : '/categories');
      categories.value = data.categories ?? [];
      db.put(STORES.preferences, categories.value, cacheKey(all)).catch(() => {});
    } catch {
      const cached = await db.get(STORES.preferences, cacheKey(all)).catch(() => null);
      if (cached?.length) categories.value = cached;
      else {
        categories.value = [];
        error.value = 'No se pudieron cargar las categorías.';
      }
    } finally {
      loading.value = false;
    }
  }

  // Las mutaciones relanzan el error (con el mensaje del backend) para que la vista lo muestre.
  async function create(name, isVisible = false) {
    await api.post('/categories', { name, isVisible });
    await load(scopeAll.value);
  }
  async function rename(id, name) {
    await api.patch(`/categories/${id}`, { name });
    await load(scopeAll.value);
  }
  async function setVisible(id, isVisible) {
    await api.patch(`/categories/${id}`, { isVisible });
    await load(scopeAll.value);
  }
  async function remove(id) {
    await api.del(`/categories/${id}`);
    await load(scopeAll.value);
  }

  return { categories, loading, error, load, create, rename, setVisible, remove };
});
