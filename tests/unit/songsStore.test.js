import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

const { repo } = vi.hoisted(() => ({
  repo: { save: vi.fn(), get: vi.fn(), remove: vi.fn() },
}));

vi.mock('../../src/services/apiClient.js', () => {
  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  }
  return {
    ApiError,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
  };
});
vi.mock('../../src/services/songRepository.js', () => ({ createSongRepository: () => repo }));
vi.mock('../../src/composables/useIndexedDB.js', () => ({
  STORES: { preferences: 'preferences' },
  useIndexedDB: () => ({ put: vi.fn(async () => {}), get: vi.fn(async () => null) }),
}));

const { api, ApiError } = await import('../../src/services/apiClient.js');
const { useSongsStore } = await import('../../src/stores/songs.store.js');

const song = (n) => ({ id: String(n), slug: `canto-${n}`, title: `Canto ${n}`, tags: [] });

describe('songs.store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('loadManifest recorre TODAS las páginas (el backend limita a 100 por página)', async () => {
    api.get.mockImplementation(async (path) => {
      const page = Number(new URLSearchParams(path.split('?')[1]).get('page'));
      const pages = { 1: [song(1), song(2)], 2: [song(3), song(4)], 3: [song(5)] };
      return { songs: pages[page], total: 5, page, pages: 3 };
    });
    const store = useSongsStore();

    await store.loadManifest();

    expect(api.get).toHaveBeenCalledTimes(3);
    expect(store.manifest.map((s) => s.id)).toEqual([
      'canto-1',
      'canto-2',
      'canto-3',
      'canto-4',
      'canto-5',
    ]);
  });

  it('la primera carga muestra "cargando"; refrescar con el catálogo ya cargado NO (así la lista conserva su scroll)', async () => {
    let release;
    api.get.mockImplementation(
      () =>
        new Promise((r) => {
          release = () => r({ songs: [song(1)], total: 1, page: 1, pages: 1 });
        })
    );
    const store = useSongsStore();

    const first = store.loadManifest();
    expect(store.loadingManifest).toBe(true); // nada que mostrar todavía
    await Promise.resolve();
    release();
    await first;
    expect(store.loadingManifest).toBe(false);
    expect(store.manifest).toHaveLength(1);

    const refresh = store.loadManifest();
    expect(store.loadingManifest).toBe(false); // sigue viéndose la lista mientras se actualiza
    expect(store.manifest).toHaveLength(1);
    await Promise.resolve();
    release();
    await refresh;
    expect(store.loadingManifest).toBe(false);
  });

  it('deleteSong usa el id numérico del catálogo cargado', async () => {
    api.get.mockResolvedValue({ songs: [song(7)], total: 1, page: 1, pages: 1 });
    const store = useSongsStore();
    await store.loadManifest();
    api.get.mockClear();

    await store.deleteSong('canto-7');

    expect(api.del).toHaveBeenCalledWith('/songs/7');
  });

  it('deleteSong con el catálogo vacío resuelve el id numérico desde el detalle (no manda el slug)', async () => {
    const store = useSongsStore();
    api.get.mockResolvedValueOnce({ song: { id: '42', slug: 'canto-x' } });
    api.get.mockResolvedValue({ songs: [], total: 0, page: 1, pages: 1 });

    await store.deleteSong('canto-x');

    expect(api.get).toHaveBeenCalledWith('/songs/canto-x');
    expect(api.del).toHaveBeenCalledWith('/songs/42');
  });

  it('getSong guarda quién creó el canto y el audio (la grabación rápida decide el permiso con eso)', async () => {
    api.get.mockResolvedValue({
      song: {
        id: 9,
        title: 'Canto 9',
        bodyRaw: 'x',
        updatedAt: 'h1',
        createdById: 2,
        audio: { url: '/songs/9/audio?v=a', bytes: 10, seconds: 3 },
      },
    });
    repo.save.mockImplementation(async (_id, _body, opts) => opts);

    const saved = await useSongsStore().getSong('canto-9');

    expect(saved.extra).toMatchObject({
      backendId: 9,
      createdById: 2,
      audio: { url: '/songs/9/audio?v=a', bytes: 10, seconds: 3 },
    });
  });

  it('getSong sin createdById en la respuesta lo deja en null (no rompe)', async () => {
    api.get.mockResolvedValue({ song: { id: 9, title: 'x', bodyRaw: 'x', updatedAt: 'h1' } });
    repo.save.mockImplementation(async (_id, _body, opts) => opts);

    expect((await useSongsStore().getSong('canto-9')).extra.createdById).toBeNull();
  });

  it('getSong sin red sirve la copia cacheada', async () => {
    api.get.mockRejectedValue(new TypeError('Failed to fetch'));
    repo.get.mockResolvedValue({ id: 'canto-1', cached: true });

    expect(await useSongsStore().getSong('canto-1')).toEqual({ id: 'canto-1', cached: true });
  });

  it('getSong con 404 NO sirve la copia vieja: la elimina y avisa', async () => {
    api.get.mockRejectedValue(new ApiError('Canto no encontrado', 404));
    repo.get.mockResolvedValue({ id: 'canto-1', cached: true });

    await expect(useSongsStore().getSong('canto-1')).rejects.toThrow(/ya no está disponible/);
    expect(repo.remove).toHaveBeenCalledWith('canto-1');
  });
});
