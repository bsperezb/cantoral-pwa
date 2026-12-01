// Repertorios COMPARTIDOS por un equipo (de otra persona): `fetchOne`, `shared` aparte de los propios,
// solo lectura para `viewer`, edición para `editor` (con su cola de guardados y el 409) y borrado solo del dueño.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

vi.mock('../../src/services/repertoireStorage.js', () => ({
  loadAll: vi.fn(async () => []),
  saveOne: vi.fn(),
  deleteOne: vi.fn(),
  getStorageMode: vi.fn(() => 'session'),
}));
vi.mock('../../src/services/repertoireRemote.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadAll: vi.fn(),
  loadOne: vi.fn(),
  saveOne: vi.fn(),
  deleteOne: vi.fn(),
  cacheItems: vi.fn(),
  cacheShared: vi.fn(),
  clearCache: vi.fn(),
  isOffline: vi.fn(() => false),
}));

const remote = await import('../../src/services/repertoireRemote.js');
const { ApiError } = await import('../../src/services/apiClient.js');
const { useAuthStore } = await import('../../src/stores/auth.store.js');
const { useRepertoiresStore } = await import('../../src/stores/repertoires.store.js');

const ME = { id: '7', name: 'Ana', email: 'ana@test.local', roles: [], permissions: [] };
const MINE = '11111111-1111-4111-8111-111111111111';
const THEIRS = '22222222-2222-4222-8222-222222222222';

const rep = (over = {}) => ({
  id: MINE,
  name: 'Mío',
  templateType: 'mass',
  liturgicalSeason: null,
  version: 1,
  ownerId: '7',
  access: 'owner',
  sharedTeams: 0,
  createdAt: 1000,
  updatedAt: 1000,
  moments: [{ id: 'm1', title: 'Entrada', songIds: [] }],
  ...over,
});
const foreign = (access, over = {}) =>
  rep({ id: THEIRS, name: 'De Edu', ownerId: '9', access, version: 4, ...over });

let store;
let auth;

const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
  await nextTick();
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

async function setup(shared) {
  setActivePinia(createPinia());
  auth = useAuthStore();
  vi.spyOn(auth, 'ensureLoaded').mockImplementation(async () => auth.user);
  auth.user = ME;
  store = useRepertoiresStore();
  remote.loadAll.mockResolvedValue({ items: [rep()], offline: false });
  remote.loadOne.mockImplementation(async (_u, id) => {
    if (shared && id === THEIRS) return { rep: structuredClone(shared), offline: false };
    throw new ApiError('Repertorio no encontrado', 404);
  });
  remote.saveOne.mockImplementation(async (r) => ({
    ...r,
    version: r.version + 1,
    updatedAt: 5000,
  }));
  await store.load();
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  remote.isOffline.mockReturnValue(false);
  remote.cacheItems.mockResolvedValue();
  remote.cacheShared.mockResolvedValue();
  remote.clearCache.mockResolvedValue();
});
afterEach(() => vi.restoreAllMocks());

describe('fetchOne y la lista de repertorios ajenos', () => {
  it('trae un repertorio compartido, se encuentra por id y NO entra en "Mis repertorios"', async () => {
    await setup(foreign('viewer'));

    const got = await store.fetchOne(THEIRS);

    expect(got).toMatchObject({ id: THEIRS, access: 'viewer', ownerId: '9' });
    expect(store.getById(THEIRS)).toBeTruthy();
    expect(store.shared.map((r) => r.id)).toEqual([THEIRS]);
    expect(store.items.map((r) => r.id)).toEqual([MINE]);
    expect(store.sorted.map((r) => r.id)).toEqual([MINE]);
  });

  it('si ya lo tiene no vuelve a pedirlo, salvo con refresh', async () => {
    await setup(foreign('viewer'));
    await store.fetchOne(THEIRS);
    await store.fetchOne(THEIRS);
    expect(remote.loadOne).toHaveBeenCalledTimes(1);

    await store.fetchOne(THEIRS, { refresh: true });
    expect(remote.loadOne).toHaveBeenCalledTimes(2);
  });

  it('sin acceso (404) devuelve null y no deja nada cargado', async () => {
    await setup(null);
    expect(await store.fetchOne(THEIRS)).toBeNull();
    expect(store.shared).toEqual([]);
  });

  it('un repertorio propio traído por id conserva en cuántos equipos está', async () => {
    await setup(null);
    store.items[0].sharedTeams = 2;
    remote.loadOne.mockResolvedValue({ rep: rep({ version: 2 }), offline: false });

    await store.fetchOne(MINE, { refresh: true });

    expect(store.getById(MINE)).toMatchObject({ version: 2, sharedTeams: 2 });
  });

  it('sin sesión no pide nada al servidor', async () => {
    await setup(foreign('viewer'));
    auth.user = null;
    expect(await store.fetchOne('33333333-3333-4333-8333-333333333333')).toBeNull();
    expect(remote.loadOne).not.toHaveBeenCalled();
  });

  it('al cambiar de usuario se vacían los repertorios ajenos', async () => {
    await setup(foreign('viewer'));
    await store.fetchOne(THEIRS);

    auth.user = { ...ME, id: '8' };
    await flush();

    expect(store.shared).toEqual([]);
  });
});

describe('permiso de lectura (viewer)', () => {
  it('rechaza TODAS las mutaciones antes de tocar nada y avisa', async () => {
    await setup(foreign('viewer'));
    await store.fetchOne(THEIRS);
    const before = JSON.stringify(store.getById(THEIRS));

    await store.update(THEIRS, { name: 'Otro' });
    await store.addMoment(THEIRS, 'Nuevo');
    await store.updateMoment(THEIRS, 'm1', { title: 'X' });
    await store.removeMoment(THEIRS, 'm1');
    await store.moveMoment(THEIRS, 'm1', 1);
    await store.addSongToMoment(THEIRS, 'm1', 'a');
    await store.removeSongFromMoment(THEIRS, 'm1', 'a');
    await store.moveSongInMoment(THEIRS, 'm1', 'a', 1);

    expect(JSON.stringify(store.getById(THEIRS))).toBe(before);
    expect(remote.saveOne).not.toHaveBeenCalled();
    expect(store.saveError).toMatch(/permiso de lectura/);
  });
});

describe('permiso de edición (editor)', () => {
  it('guarda cambios con la version del repertorio ajeno y adopta la de la respuesta', async () => {
    await setup(foreign('editor'));
    await store.fetchOne(THEIRS);

    await store.addSongToMoment(THEIRS, 'm1', 'pan-del-cielo');

    expect(remote.saveOne).toHaveBeenCalledTimes(1);
    expect(remote.saveOne.mock.calls[0][0]).toMatchObject({ id: THEIRS, version: 4 });
    expect(remote.saveOne.mock.calls[0][0].moments[0].songIds).toEqual(['pan-del-cielo']);
    expect(store.getById(THEIRS)).toMatchObject({ version: 5, access: 'editor' });
    expect(store.shared).toHaveLength(1);
    expect(store.items).toHaveLength(1); // no se coló en los propios
    expect(remote.cacheShared).toHaveBeenCalled();
  });

  it('una ráfaga de clics se fusiona igual que en los propios (sin 409 contra uno mismo)', async () => {
    await setup(foreign('editor'));
    await store.fetchOne(THEIRS);

    await Promise.all(['a', 'b', 'c', 'd'].map((s) => store.addSongToMoment(THEIRS, 'm1', s)));

    expect(remote.saveOne.mock.calls.length).toBeLessThanOrEqual(2);
    const last = remote.saveOne.mock.calls.at(-1)[0];
    expect(last.moments[0].songIds).toEqual(['a', 'b', 'c', 'd']);
  });

  it('un 409 reemplaza el repertorio AJENO por el vigente y avisa', async () => {
    await setup(foreign('editor'));
    await store.fetchOne(THEIRS);
    const current = {
      ...foreign('editor', { name: 'Editado por la dueña', version: 9 }),
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T11:00:00.000Z',
    };
    remote.saveOne.mockRejectedValue(new ApiError('Otra persona modificó', 409, { current }));

    await store.update(THEIRS, { name: 'Mío' });
    await flush();

    expect(store.getById(THEIRS)).toMatchObject({ name: 'Editado por la dueña', version: 9 });
    expect(store.shared).toHaveLength(1);
    expect(store.items).toHaveLength(1);
    expect(store.saveError).toMatch(/Otra persona modificó/);
  });

  it('si el servidor lo rechaza (403/404) vuelve a pedir el repertorio ajeno', async () => {
    await setup(foreign('editor'));
    await store.fetchOne(THEIRS);
    remote.saveOne.mockRejectedValue(new ApiError('Solo tienes permiso de lectura', 403));
    remote.loadOne.mockResolvedValue({ rep: foreign('viewer', { version: 6 }), offline: false });

    await store.addSongToMoment(THEIRS, 'm1', 'a');
    await flush();

    expect(store.getById(THEIRS)).toMatchObject({ access: 'viewer', version: 6 });
    expect(store.getById(THEIRS).moments[0].songIds).toEqual([]);
    expect(store.saveError).toMatch(/permiso de lectura/);
  });

  it('NO puede borrar el repertorio de otra persona', async () => {
    await setup(foreign('editor'));
    await store.fetchOne(THEIRS);

    await store.remove(THEIRS);

    expect(remote.deleteOne).not.toHaveBeenCalled();
    expect(store.getById(THEIRS)).toBeTruthy();
    expect(store.saveError).toMatch(/dueño/);
  });
});

describe('applyServerChange', () => {
  it('refleja el tiempo y la version que fijó el servidor al vincular a un equipo', async () => {
    await setup(null);

    store.applyServerChange(MINE, { liturgicalSeason: 'adviento', version: 2 });

    expect(store.getById(MINE)).toMatchObject({ liturgicalSeason: 'adviento', version: 2 });
    expect(remote.cacheItems).toHaveBeenCalled();
  });

  it('ignora un id desconocido', async () => {
    await setup(null);
    expect(() => store.applyServerChange('nope', { version: 2 })).not.toThrow();
  });
});
