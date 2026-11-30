import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

const { idb } = vi.hoisted(() => ({ idb: { store: new Map() } }));
vi.mock('../../src/services/apiClient.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));
vi.mock('../../src/composables/useIndexedDB.js', () => ({
  STORES: { preferences: 'preferences' },
  useIndexedDB: () => ({
    put: vi.fn(async (_s, v, k) => idb.store.set(k, v)),
    get: vi.fn(async (_s, k) => idb.store.get(k) ?? null),
  }),
}));

const { api } = await import('../../src/services/apiClient.js');
const { useCategoriesStore } = await import('../../src/stores/categories.store.js');

const LIST = [
  { id: 1, name: 'Entrada', slug: 'entrada', songCount: 3 },
  { id: 2, name: 'Comunión', slug: 'comunion', songCount: 0 },
];

describe('categories.store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    idb.store.clear();
  });

  it('load trae las categorías visibles de la API y las cachea', async () => {
    api.get.mockResolvedValue({ categories: LIST });
    const s = useCategoriesStore();
    await s.load();
    expect(api.get).toHaveBeenCalledWith('/categories');
    expect(s.categories).toEqual(LIST);
    expect(idb.store.get('cachedCategories')).toEqual(LIST);
  });

  it('load(true) pide TODAS (?scope=all) y usa una caché aparte', async () => {
    api.get.mockResolvedValue({ categories: LIST });
    const s = useCategoriesStore();
    await s.load(true);
    expect(api.get).toHaveBeenCalledWith('/categories?scope=all');
    expect(idb.store.get('cachedCategoriesAll')).toEqual(LIST);
    expect(idb.store.has('cachedCategories')).toBe(false);
  });

  it('setVisible hace PATCH y recarga con el mismo alcance', async () => {
    api.get.mockResolvedValue({ categories: LIST });
    const s = useCategoriesStore();
    await s.load(true);
    await s.setVisible(2, true);
    expect(api.patch).toHaveBeenCalledWith('/categories/2', { isVisible: true });
    expect(api.get).toHaveBeenLastCalledWith('/categories?scope=all');
  });

  it('create envía isVisible=false por defecto (nacen ocultas)', async () => {
    api.get.mockResolvedValue({ categories: LIST });
    const s = useCategoriesStore();
    await s.create('Pascua');
    expect(api.post).toHaveBeenCalledWith('/categories', { name: 'Pascua', isVisible: false });
  });

  it('sin red usa la copia cacheada', async () => {
    idb.store.set('cachedCategories', LIST);
    api.get.mockRejectedValue(new Error('offline'));
    const s = useCategoriesStore();
    await s.load();
    expect(s.categories).toEqual(LIST);
    expect(s.error).toBeNull();
  });

  it('sin red y sin caché expone un error', async () => {
    api.get.mockRejectedValue(new Error('offline'));
    const s = useCategoriesStore();
    await s.load();
    expect(s.categories).toEqual([]);
    expect(s.error).toMatch(/No se pudieron cargar/);
  });

  it('create / rename / remove llaman al endpoint correcto y recargan', async () => {
    api.get.mockResolvedValue({ categories: LIST });
    const s = useCategoriesStore();
    await s.create('Pascua');
    expect(api.post).toHaveBeenCalledWith('/categories', { name: 'Pascua', isVisible: false });
    await s.rename(2, 'Comunión eucarística');
    expect(api.patch).toHaveBeenCalledWith('/categories/2', { name: 'Comunión eucarística' });
    await s.remove(1);
    expect(api.del).toHaveBeenCalledWith('/categories/1');
    expect(api.get).toHaveBeenCalledTimes(3); // una recarga por mutación
  });

  it('las mutaciones relanzan el error del backend (p. ej. 409 duplicada)', async () => {
    api.post.mockRejectedValue(new Error('Ya existe una categoría con ese nombre'));
    const s = useCategoriesStore();
    await expect(s.create('Entrada')).rejects.toThrow(/Ya existe/);
  });
});
