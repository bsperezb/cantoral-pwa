import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick, isReactive } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

vi.mock('../../src/services/repertoireStorage.js', () => ({
  loadAll: vi.fn(),
  saveOne: vi.fn(),
  deleteOne: vi.fn(),
  getStorageMode: vi.fn(() => 'session'),
}));
vi.mock('../../src/services/repertoireRemote.js', async (importOriginal) => ({
  ...(await importOriginal()), // fromApi, OfflineError, isNetworkError… reales
  loadAll: vi.fn(),
  saveOne: vi.fn(),
  deleteOne: vi.fn(),
  cacheItems: vi.fn(),
  clearCache: vi.fn(),
  isOffline: vi.fn(() => false),
}));

const local = await import('../../src/services/repertoireStorage.js');
const remote = await import('../../src/services/repertoireRemote.js');
const { ApiError } = await import('../../src/services/apiClient.js');
const { isUuid } = await import('../../src/services/uuid.js');
const { useAuthStore } = await import('../../src/stores/auth.store.js');
const { useRepertoiresStore } = await import('../../src/stores/repertoires.store.js');

const USER = { id: '7', name: 'Ana', email: 'ana@test.local', roles: [], permissions: [] };
const REP_ID = '11111111-1111-4111-8111-111111111111';

const rep = (over = {}) => ({
  id: REP_ID,
  name: 'Misa',
  templateType: 'mass',
  liturgicalSeason: null,
  version: 1,
  ownerId: '7',
  access: 'owner',
  createdAt: 1000,
  updatedAt: 1000,
  moments: [
    { id: 'm1', title: 'Entrada', songIds: [] },
    { id: 'm2', title: 'Salida', songIds: [] },
  ],
  ...over,
});
const dto = (over = {}) => ({
  ...rep(),
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T11:00:00.000Z',
  ...over,
});

let store;
let auth;

const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
  await nextTick();
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

/** Crea pinia + auth (con o sin sesión; `ensureLoaded` resuelto) + store. */
function setup({ user = null } = {}) {
  setActivePinia(createPinia());
  auth = useAuthStore();
  vi.spyOn(auth, 'ensureLoaded').mockImplementation(async () => auth.user);
  auth.user = user;
  store = useRepertoiresStore();
}

/** Entra con sesión de la cuenta y deja cargado `repertorios`. */
async function setupAccount(reps = [rep()]) {
  setup({ user: USER });
  remote.loadAll.mockResolvedValue({ items: reps, offline: false });
  local.loadAll.mockResolvedValue([]);
  await store.load();
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  remote.isOffline.mockReturnValue(false);
  local.getStorageMode.mockReturnValue('session');
  local.loadAll.mockResolvedValue([]);
  local.saveOne.mockResolvedValue();
  local.deleteOne.mockResolvedValue();
  remote.cacheItems.mockResolvedValue();
  remote.clearCache.mockResolvedValue();
});
afterEach(() => vi.restoreAllMocks());

describe('sin sesión (anónimo): todo sigue como antes', () => {
  it('carga del dispositivo y no toca el servidor', async () => {
    setup();
    local.loadAll.mockResolvedValue([rep()]);

    await store.load();

    expect(store.items).toHaveLength(1);
    expect(store.loaded).toBe(true);
    expect(store.offline).toBe(false);
    expect(store.storageMode).toBe('session');
    expect(store.inAccount).toBe(false);
    expect(remote.loadAll).not.toHaveBeenCalled();
  });

  it('una mutación guarda una copia PLANA (IndexedDB no clona proxies reactivos) y nada en el servidor', async () => {
    setup();
    local.loadAll.mockResolvedValue([rep()]);
    await store.load();

    await store.addSongToMoment(REP_ID, 'm1', 'pan-del-cielo');

    const saved = local.saveOne.mock.calls[0][0];
    expect(isReactive(saved)).toBe(false);
    expect(() => structuredClone(saved)).not.toThrow();
    expect(saved.moments[0].songIds).toEqual(['pan-del-cielo']);
    expect(remote.saveOne).not.toHaveBeenCalled();
  });

  it('create usa ids UUID válidos (repertorio y momentos) y no inventa version', async () => {
    setup();
    await store.load();

    const created = await store.create({ name: '  Misa del domingo ', templateType: 'mass' });

    expect(isUuid(created.id)).toBe(true);
    expect(created.name).toBe('Misa del domingo');
    expect(created.moments.length).toBeGreaterThan(5);
    for (const m of created.moments) expect(isUuid(m.id)).toBe(true);
    expect(created.version).toBeUndefined();
    expect(local.saveOne).toHaveBeenCalledTimes(1);
  });

  it('puede guardar el tiempo litúrgico y quitarlo', async () => {
    setup();
    local.loadAll.mockResolvedValue([rep()]);
    await store.load();

    await store.update(REP_ID, { liturgicalSeason: 'cuaresma' });
    expect(local.saveOne.mock.calls[0][0].liturgicalSeason).toBe('cuaresma');
    await store.update(REP_ID, { liturgicalSeason: null });
    expect(local.saveOne.mock.calls[1][0].liturgicalSeason).toBeNull();
  });

  it('remove borra del dispositivo', async () => {
    setup();
    local.loadAll.mockResolvedValue([rep()]);
    await store.load();
    await store.remove(REP_ID);
    expect(local.deleteOne).toHaveBeenCalledWith(REP_ID);
    expect(store.items).toHaveLength(0);
  });
});

describe('con sesión: carga de la cuenta', () => {
  it('espera a conocer la sesión ANTES de cargar (un deep link no debe cargar lo local)', async () => {
    setup();
    let resolveSession;
    auth.ensureLoaded.mockImplementation(() => new Promise((r) => (resolveSession = r)));
    remote.loadAll.mockResolvedValue({ items: [rep()], offline: false });

    const loading = store.load();
    await flush();
    expect(remote.loadAll).not.toHaveBeenCalled();
    expect(local.loadAll).not.toHaveBeenCalled();
    expect(store.loaded).toBe(false);

    auth.user = USER;
    resolveSession(USER);
    await loading;

    expect(remote.loadAll).toHaveBeenCalledWith('7');
    expect(store.items.map((r) => r.id)).toEqual([REP_ID]);
    expect(store.storageMode).toBe('account');
  });

  it('refleja que lo que se ve viene de la copia sin conexión', async () => {
    setup({ user: USER });
    remote.loadAll.mockResolvedValue({ items: [rep()], offline: true });
    await store.load();
    expect(store.offline).toBe(true);
    expect(store.loaded).toBe(true);
  });

  it('un fallo de carga NO deja "Cargando…" para siempre: loaded true, lista vacía y aviso', async () => {
    setup({ user: USER });
    remote.loadAll.mockRejectedValue(new ApiError('boom', 500));
    await store.load();
    expect(store.loaded).toBe(true);
    expect(store.items).toEqual([]);
    expect(store.loadError).toMatch(/No se pudieron cargar/);
    expect(store.offline).toBe(false);
  });

  it('sin red y sin copia marca offline', async () => {
    setup({ user: USER });
    remote.loadAll.mockRejectedValue(new TypeError('Failed to fetch'));
    await store.load();
    expect(store.loaded).toBe(true);
    expect(store.offline).toBe(true);
  });

  it('al volver la red recarga de la cuenta si lo que se veía era la copia local', async () => {
    setup({ user: USER });
    remote.loadAll.mockResolvedValueOnce({ items: [rep()], offline: true });
    await store.load();
    remote.loadAll.mockResolvedValue({ items: [rep(), rep({ id: 'otro' })], offline: false });

    window.dispatchEvent(new Event('online'));
    await flush();

    expect(store.offline).toBe(false);
    expect(store.items).toHaveLength(2);
  });
});

describe('con sesión: cambios de sesión', () => {
  it('al iniciar sesión estando cargado como anónimo, recarga desde la cuenta', async () => {
    setup();
    local.loadAll.mockResolvedValue([rep({ id: 'local' })]);
    await store.load();
    remote.loadAll.mockResolvedValue({ items: [rep()], offline: false });

    auth.user = USER;
    await flush();

    expect(remote.loadAll).toHaveBeenCalledWith('7');
    expect(store.items.map((r) => r.id)).toEqual([REP_ID]);
    expect(store.loaded).toBe(true);
  });

  it('al cerrar sesión vacía la cuenta, borra su copia sin conexión y vuelve a lo del dispositivo', async () => {
    await setupAccount();
    local.loadAll.mockResolvedValue([rep({ id: 'local' })]);

    auth.user = null;
    await flush();

    expect(remote.clearCache).toHaveBeenCalledWith('7');
    expect(store.items.map((r) => r.id)).toEqual(['local']);
    expect(store.inAccount).toBe(false);
  });

  it('al cambiar de usuario borra la copia del anterior y carga la del nuevo', async () => {
    await setupAccount();
    remote.loadAll.mockResolvedValue({ items: [rep({ id: 'de-beto' })], offline: false });

    auth.user = { ...USER, id: '8' };
    await flush();

    expect(remote.clearCache).toHaveBeenCalledWith('7');
    expect(remote.loadAll).toHaveBeenLastCalledWith('8');
    expect(store.items.map((r) => r.id)).toEqual(['de-beto']);
  });

  it('la primera resolución de la sesión al abrir la app NO provoca una recarga extra', async () => {
    setup(); // nadie ha llamado a load(): loaded = false
    auth.user = USER;
    await flush();
    expect(remote.loadAll).not.toHaveBeenCalled();
    expect(local.loadAll).not.toHaveBeenCalled();
  });
});

describe('con sesión: guardados', () => {
  /** saveOne controlable: cada llamada queda pendiente hasta que el test la resuelva. */
  function gatedSaves() {
    const calls = [];
    const state = { inflight: 0, maxInflight: 0 };
    remote.saveOne.mockImplementation(
      (r) =>
        new Promise((resolve, reject) => {
          state.inflight++;
          state.maxInflight = Math.max(state.maxInflight, state.inflight);
          calls.push({
            rep: structuredClone(r),
            ok: (v) => {
              state.inflight--;
              resolve(v);
            },
            fail: (e) => {
              state.inflight--;
              reject(e);
            },
          });
        })
    );
    return { calls, state };
  }

  it('una ráfaga de mutaciones en el mismo instante hace UN solo guardado con todo dentro', async () => {
    await setupAccount();
    remote.saveOne.mockImplementation(async (r) => ({
      ...r,
      version: r.version + 1,
      updatedAt: 5000,
    }));

    await Promise.all([
      store.addSongToMoment(REP_ID, 'm1', 'a'),
      store.addSongToMoment(REP_ID, 'm1', 'b'),
      store.addSongToMoment(REP_ID, 'm1', 'c'),
    ]);

    expect(remote.saveOne).toHaveBeenCalledTimes(1);
    expect(remote.saveOne.mock.calls[0][0].moments[0].songIds).toEqual(['a', 'b', 'c']);
    expect(store.getById(REP_ID).version).toBe(2);
    expect(store.getById(REP_ID).updatedAt).toBe(5000);
  });

  it('con un guardado en vuelo, lo que llega se fusiona en UNO solo en espera y usa la version de la respuesta anterior', async () => {
    await setupAccount();
    const { calls, state } = gatedSaves();

    const p1 = store.addSongToMoment(REP_ID, 'm1', 'a');
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    const p2 = store.addSongToMoment(REP_ID, 'm1', 'b');
    const p3 = store.addSongToMoment(REP_ID, 'm1', 'c');
    await flush();
    expect(calls).toHaveLength(1); // el segundo espera: nunca dos a la vez
    expect(calls[0].rep.version).toBe(1);

    calls[0].ok({ ...calls[0].rep, version: 2, updatedAt: 2000 });
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].rep.version).toBe(2); // la version de la respuesta, no la vieja
    expect(calls[1].rep.moments[0].songIds).toEqual(['a', 'b', 'c']);

    calls[1].ok({ ...calls[1].rep, version: 3, updatedAt: 3000 });
    await Promise.all([p1, p2, p3]);

    expect(remote.saveOne).toHaveBeenCalledTimes(2);
    expect(state.maxInflight).toBe(1);
    expect(store.getById(REP_ID).version).toBe(3);
    expect(store.saveError).toBe('');
  });

  it('el guardado remoto recibe una copia plana y solo fusiona version y updatedAt de la respuesta', async () => {
    await setupAccount();
    remote.saveOne.mockImplementation(async (r) => {
      expect(isReactive(r)).toBe(false);
      return { ...r, name: 'NOMBRE DEL SERVIDOR', version: 2, updatedAt: 7000 };
    });

    await store.addMoment(REP_ID, 'Nuevo');

    const live = store.getById(REP_ID);
    expect(live.version).toBe(2);
    expect(live.name).toBe('Misa'); // no se pisa lo que la persona está editando
    expect(live.moments.map((m) => m.title)).toEqual(['Entrada', 'Salida', 'Nuevo']);
    expect(remote.cacheItems).toHaveBeenCalled();
  });

  it('si el guardado falla vuelve al último estado confirmado y avisa', async () => {
    await setupAccount();
    remote.saveOne.mockRejectedValue(new ApiError('Hay cantos que no existen', 400));
    remote.loadAll.mockResolvedValue({ items: [rep()], offline: false }); // estado del servidor

    await store.addSongToMoment(REP_ID, 'm1', 'fantasma');

    expect(store.getById(REP_ID).moments[0].songIds).toEqual([]); // restaurado
    expect(store.saveError).toContain('Hay cantos que no existen');
    expect(store.saveError).toContain('Se restauró la última versión guardada');
    expect(remote.loadAll).toHaveBeenCalledTimes(2); // carga inicial + recarga tras el fallo
  });

  it('un 409 adopta el estado actual del servidor y avisa de que otra persona modificó el repertorio', async () => {
    await setupAccount();
    const current = dto({ name: 'Cambio de otra pestaña', version: 5 });
    remote.saveOne.mockRejectedValue(
      new ApiError('Otra persona modificó este repertorio', 409, { current })
    );

    await store.update(REP_ID, { name: 'Mi cambio' });

    const live = store.getById(REP_ID);
    expect(live.name).toBe('Cambio de otra pestaña');
    expect(live.version).toBe(5);
    expect(typeof live.updatedAt).toBe('number'); // fechas ISO normalizadas a ms
    expect(store.saveError).toBe(
      'Otra persona modificó este repertorio; se cargó la versión más reciente.'
    );
    expect(remote.loadAll).toHaveBeenCalledTimes(1); // no hace falta recargar: 409 trae el estado
  });

  it('una caída de red durante el guardado restaura, pasa a solo lectura y lo explica', async () => {
    await setupAccount();
    remote.saveOne.mockRejectedValue(new remote.OfflineError());
    remote.loadAll.mockResolvedValue({ items: [rep()], offline: true });

    await store.addSongToMoment(REP_ID, 'm1', 'a');

    expect(store.offline).toBe(true);
    expect(store.saveError).toBe(remote.OFFLINE_MESSAGE);
    expect(store.getById(REP_ID).moments[0].songIds).toEqual([]);
  });

  it('sin conexión rechaza la edición ANTES de tocar nada', async () => {
    await setupAccount();
    remote.isOffline.mockReturnValue(true);

    await store.addSongToMoment(REP_ID, 'm1', 'a');
    await store.update(REP_ID, { name: 'X' });
    await store.moveMoment(REP_ID, 'm1', 1);

    expect(remote.saveOne).not.toHaveBeenCalled();
    expect(store.getById(REP_ID).moments[0].songIds).toEqual([]);
    expect(store.getById(REP_ID).name).toBe('Misa');
    expect(store.getById(REP_ID).moments.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(store.saveError).toBe(remote.OFFLINE_MESSAGE);
  });

  it('viendo la copia local (offline cargado) también es solo lectura', async () => {
    setup({ user: USER });
    remote.loadAll.mockResolvedValue({ items: [rep()], offline: true });
    await store.load();

    await store.addMoment(REP_ID, 'Nuevo');

    expect(remote.saveOne).not.toHaveBeenCalled();
    expect(store.getById(REP_ID).moments).toHaveLength(2);
  });

  it('una edición correcta limpia el aviso anterior', async () => {
    await setupAccount();
    remote.isOffline.mockReturnValue(true);
    await store.addMoment(REP_ID, 'x');
    expect(store.saveError).not.toBe('');

    remote.isOffline.mockReturnValue(false);
    remote.saveOne.mockImplementation(async (r) => ({ ...r, version: 2 }));
    await store.addMoment(REP_ID, 'y');

    expect(store.saveError).toBe('');
  });

  it('cambiar el tiempo litúrgico viaja al servidor', async () => {
    await setupAccount();
    remote.saveOne.mockImplementation(async (r) => ({ ...r, version: 2 }));

    await store.update(REP_ID, { liturgicalSeason: 'pascua' });

    expect(remote.saveOne.mock.calls[0][0].liturgicalSeason).toBe('pascua');
    expect(local.saveOne).not.toHaveBeenCalled();
  });
});

describe('con sesión: crear y borrar', () => {
  it('create hace POST (sin version) y adopta la version y los datos del servidor', async () => {
    await setupAccount([]);
    remote.saveOne.mockImplementation(async (r) => ({
      ...r,
      version: 1,
      ownerId: '7',
      access: 'owner',
      createdAt: 111,
      updatedAt: 222,
    }));

    const created = await store.create({
      name: ' Misa de Cuaresma ',
      templateType: 'blank',
      liturgicalSeason: 'cuaresma',
    });

    const sent = remote.saveOne.mock.calls[0][0];
    expect(sent.version).toBeUndefined();
    expect(sent.name).toBe('Misa de Cuaresma');
    expect(sent.liturgicalSeason).toBe('cuaresma');
    expect(created.version).toBe(1);
    expect(created.updatedAt).toBe(222);
    expect(store.items).toHaveLength(1);
    expect(store.getById(created.id).version).toBe(1); // el objeto reactivo, no una copia suelta
  });

  it('si create falla se quita de la lista, se lanza el error y queda el aviso', async () => {
    await setupAccount([]);
    remote.saveOne.mockRejectedValue(new ApiError('Alcanzaste el máximo de 200 repertorios', 400));

    await expect(store.create({ name: 'X', templateType: 'blank' })).rejects.toMatchObject({
      status: 400,
    });

    expect(store.items).toHaveLength(0);
    expect(store.saveError).toBe('Alcanzaste el máximo de 200 repertorios');
  });

  it('create sin conexión no añade nada y falla con el aviso', async () => {
    await setupAccount([]);
    remote.isOffline.mockReturnValue(true);
    await expect(store.create({ name: 'X', templateType: 'blank' })).rejects.toThrow(
      /Sin conexión/
    );
    expect(store.items).toHaveLength(0);
    expect(remote.saveOne).not.toHaveBeenCalled();
  });

  it('remove borra en el servidor', async () => {
    await setupAccount();
    remote.deleteOne.mockResolvedValue();
    await store.remove(REP_ID);
    expect(remote.deleteOne).toHaveBeenCalledWith(REP_ID);
    expect(store.items).toHaveLength(0);
    expect(local.deleteOne).not.toHaveBeenCalled();
  });

  it('si remove falla restaura el repertorio y avisa', async () => {
    await setupAccount();
    remote.deleteOne.mockRejectedValue(new ApiError('boom', 500));
    await store.remove(REP_ID);
    expect(store.items.map((r) => r.id)).toEqual([REP_ID]);
    expect(store.saveError).toBe('boom');
  });

  it('si en el servidor ya no existía (404) queda borrado sin molestar', async () => {
    await setupAccount();
    remote.deleteOne.mockRejectedValue(new ApiError('no existe', 404));
    await store.remove(REP_ID);
    expect(store.items).toHaveLength(0);
    expect(store.saveError).toBe('');
  });
});

describe('importar los repertorios del dispositivo', () => {
  const published = new Set(['a', 'b']);

  /** `local.loadAll` devuelve lo que quede; `deleteOne` lo va quitando. */
  function localData(list) {
    const data = [...list];
    local.loadAll.mockImplementation(async () => [...data]);
    local.deleteOne.mockImplementation(async (id) => {
      const i = data.findIndex((r) => r.id === id);
      if (i >= 0) data.splice(i, 1);
    });
    return data;
  }
  const legacy = () => ({
    id: 'r-lq3k2-ab12cd', // id viejo de HTTP-por-IP: no es UUID
    name: 'x'.repeat(200),
    templateType: 'inventada',
    moments: [
      { id: 'm-viejo', title: '', songIds: ['a', 'fantasma', 'b'] },
      { id: '22222222-2222-4222-8222-222222222222', title: 'Salida', songIds: [] },
    ],
  });

  it('el aviso aparece con sesión y repertorios locales, y "Ahora no" lo oculta durante la sesión', async () => {
    setup({ user: USER });
    remote.loadAll.mockResolvedValue({ items: [], offline: false });
    localData([rep({ id: 'l1' }), rep({ id: 'l2' })]);
    await store.load();

    expect(store.localPending).toBe(2);
    expect(store.showImport).toBe(true);

    store.dismissImport();

    expect(store.showImport).toBe(false);
    expect(sessionStorage.getItem('cantoral.importDismissed')).toBe('1');
    // Una pestaña nueva del mismo navegador (mismo sessionStorage) lo recuerda.
    setup({ user: USER });
    expect(store.showImport).toBe(false);
  });

  it('sin sesión no hay nada que importar', async () => {
    setup();
    localData([rep({ id: 'l1' })]);
    await store.load();
    expect(store.localPending).toBe(0);
    expect(store.showImport).toBe(false);
  });

  it('sube cada repertorio saneado: ids válidos, solo cantos publicados, límites y sin version', async () => {
    setup({ user: USER });
    const data = localData([legacy()]);
    remote.loadAll.mockResolvedValue({ items: [], offline: false });
    remote.saveOne.mockImplementation(async (r) => ({ ...r, version: 1 }));
    await store.load();

    const summary = await store.importLocal(published);

    expect(summary).toEqual({ uploaded: 1, failed: [] });
    const sent = remote.saveOne.mock.calls[0][0];
    expect(isUuid(sent.id)).toBe(true);
    expect(sent.id).not.toBe('r-lq3k2-ab12cd');
    expect(sent.name).toHaveLength(120);
    expect(sent.templateType).toBe('blank');
    expect(sent.liturgicalSeason).toBeNull();
    expect(sent).not.toHaveProperty('version');
    expect(sent.moments.map((m) => isUuid(m.id))).toEqual([true, true]);
    expect(sent.moments[0].id).not.toBe('m-viejo');
    expect(sent.moments[0].title).toBe('Momento'); // título vacío → valor por defecto
    expect(sent.moments[0].songIds).toEqual(['a', 'b']); // "fantasma" no está publicado
    expect(sent.moments[1].id).toBe('22222222-2222-4222-8222-222222222222'); // un UUID válido se conserva
    expect(data).toHaveLength(0); // lo subido se borró del dispositivo
    expect(store.importing).toBe(false);
    expect(store.localPending).toBe(0);
  });

  it('un 409 (ya estaba subido) cuenta como subido; un fallo se conserva y se reporta', async () => {
    setup({ user: USER });
    const data = localData([
      rep({ id: 'ya-subido', name: 'Ya subido' }),
      rep({ id: 'falla', name: 'Falla' }),
      rep({ id: 'bien', name: 'Bien' }),
    ]);
    remote.loadAll.mockResolvedValue({ items: [], offline: false });
    remote.saveOne.mockImplementation(async (r) => {
      if (r.name === 'Ya subido') throw new ApiError('Ya existe un repertorio con ese id', 409);
      if (r.name === 'Falla') throw new ApiError('Hay cantos que no existen', 400);
      return { ...r, version: 1 };
    });
    await store.load();

    const summary = await store.importLocal(published);

    expect(summary.uploaded).toBe(2);
    expect(summary.failed).toEqual([{ name: 'Falla', reason: 'Hay cantos que no existen' }]);
    expect(data.map((r) => r.id)).toEqual(['falla']); // lo fallido se conserva en el dispositivo
    expect(store.localPending).toBe(1);
  });

  it('sin conexión no sube nada y lo explica en el resumen', async () => {
    setup({ user: USER });
    const data = localData([rep({ id: 'l1', name: 'Local' })]);
    remote.loadAll.mockResolvedValue({ items: [], offline: false });
    remote.saveOne.mockRejectedValue(new remote.OfflineError());
    await store.load();

    const summary = await store.importLocal(published);

    expect(summary.uploaded).toBe(0);
    expect(summary.failed[0]).toEqual({ name: 'Local', reason: remote.OFFLINE_MESSAGE });
    expect(data).toHaveLength(1);
  });

  it('al terminar recarga la lista de la cuenta con lo subido', async () => {
    setup({ user: USER });
    localData([rep({ id: 'l1' })]);
    remote.loadAll.mockResolvedValueOnce({ items: [], offline: false });
    remote.saveOne.mockImplementation(async (r) => ({ ...r, version: 1 }));
    await store.load();
    remote.loadAll.mockResolvedValue({ items: [rep({ id: 'l1' })], offline: false });

    await store.importLocal(published);

    expect(store.items.map((r) => r.id)).toEqual(['l1']);
  });
});
