import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { idb } = vi.hoisted(() => ({ idb: { store: new Map(), failPut: false, failGet: false } }));

vi.mock('../../src/services/apiClient.js', () => {
  class ApiError extends Error {
    constructor(message, status, details) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.details = details;
    }
  }
  return { ApiError, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() } };
});
vi.mock('../../src/composables/useIndexedDB.js', () => ({
  STORES: { preferences: 'preferences' },
  useIndexedDB: () => ({
    put: vi.fn(async (_s, v, k) => {
      if (idb.failPut) throw new Error('QuotaExceeded');
      idb.store.set(k, v);
    }),
    get: vi.fn(async (_s, k) => {
      if (idb.failGet) throw new Error('IDB roto');
      return idb.store.get(k) ?? null;
    }),
    delete: vi.fn(async (_s, k) => void idb.store.delete(k)),
  }),
}));

const { api, ApiError } = await import('../../src/services/apiClient.js');
const remote = await import('../../src/services/repertoireRemote.js');

const dto = (over = {}) => ({
  id: 'r1',
  name: 'Misa',
  templateType: 'mass',
  liturgicalSeason: 'cuaresma',
  version: 3,
  ownerId: '7',
  access: 'owner',
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T11:00:00.000Z',
  moments: [{ id: 'm1', title: 'Entrada', songIds: ['a', 'b'] }],
  ...over,
});
const ui = (over = {}) => remote.fromApi(dto(over));

beforeEach(() => {
  vi.clearAllMocks();
  idb.store.clear();
  idb.failPut = false;
  idb.failGet = false;
});
afterEach(() => vi.restoreAllMocks());

describe('fromApi', () => {
  it('convierte las fechas ISO a milisegundos y conserva version, dueño y acceso', () => {
    const rep = remote.fromApi(dto());
    expect(rep.createdAt).toBe(Date.parse('2026-11-30T10:00:00.000Z'));
    expect(rep.updatedAt).toBe(Date.parse('2026-11-30T11:00:00.000Z'));
    expect(typeof rep.updatedAt).toBe('number');
    expect(rep).toMatchObject({
      id: 'r1',
      version: 3,
      ownerId: '7',
      access: 'owner',
      name: 'Misa',
    });
  });

  it('copia los momentos (no comparte referencias con la respuesta)', () => {
    const raw = dto();
    const rep = remote.fromApi(raw);
    rep.moments[0].songIds.push('zzz');
    expect(raw.moments[0].songIds).toEqual(['a', 'b']);
  });

  it('sin tiempo litúrgico queda en null y sin access asume owner', () => {
    const raw = dto({ liturgicalSeason: undefined });
    delete raw.access;
    const rep = remote.fromApi(raw);
    expect(rep.liturgicalSeason).toBeNull();
    expect(rep.access).toBe('owner');
  });
});

describe('isNetworkError', () => {
  it('solo los fallos de red lo son: un error del servidor o uno cualquiera no', () => {
    expect(remote.isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(remote.isNetworkError(new remote.OfflineError())).toBe(true);
    expect(remote.isNetworkError(new ApiError('boom', 500))).toBe(false);
    expect(remote.isNetworkError(new Error('otro'))).toBe(false);
  });
});

describe('loadAll', () => {
  it('devuelve los repertorios mapeados y guarda la copia local del usuario', async () => {
    api.get.mockResolvedValue({ repertoires: [dto()] });

    const res = await remote.loadAll('7');

    expect(api.get).toHaveBeenCalledWith('/repertoires');
    expect(res.offline).toBe(false);
    expect(res.items).toEqual([ui()]);
    expect(idb.store.get('cachedRepertoires:7')).toEqual(res.items);
  });

  it('la copia es de cada usuario: no se mezcla entre cuentas', async () => {
    api.get.mockResolvedValue({ repertoires: [dto()] });
    await remote.loadAll('7');
    api.get.mockResolvedValue({ repertoires: [dto({ id: 'r2' })] });
    await remote.loadAll('8');
    expect(idb.store.get('cachedRepertoires:7')[0].id).toBe('r1');
    expect(idb.store.get('cachedRepertoires:8')[0].id).toBe('r2');
  });

  it('sin red sirve la última copia y avisa con offline: true', async () => {
    idb.store.set('cachedRepertoires:7', [ui()]);
    api.get.mockRejectedValue(new TypeError('Failed to fetch'));

    const res = await remote.loadAll('7');

    expect(res).toEqual({ items: [ui()], offline: true });
  });

  it('sin red y sin copia relanza el fallo de red', async () => {
    api.get.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(remote.loadAll('7')).rejects.toBeInstanceOf(TypeError);
  });

  it('sin red y con la copia ilegible también relanza el fallo original', async () => {
    idb.failGet = true;
    api.get.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(remote.loadAll('7')).rejects.toBeInstanceOf(TypeError);
  });

  it.each([401, 500])(
    'un %s del servidor NO se disfraza de sin conexión aunque haya copia',
    async (status) => {
      idb.store.set('cachedRepertoires:7', [ui()]);
      api.get.mockRejectedValue(new ApiError('x', status));
      await expect(remote.loadAll('7')).rejects.toMatchObject({ status });
    }
  );

  it('si la copia no se puede guardar (cuota) la carga igualmente funciona', async () => {
    idb.failPut = true;
    api.get.mockResolvedValue({ repertoires: [dto()] });
    const res = await remote.loadAll('7');
    expect(res.items).toHaveLength(1);
  });
});

describe('saveOne', () => {
  it('sin version crea con POST y manda solo lo que el servidor acepta', async () => {
    api.post.mockResolvedValue({ repertoire: dto({ version: 1 }) });
    const rep = {
      ...ui(),
      version: undefined,
      ownerId: '7',
      access: 'owner',
      createdAt: 1,
      updatedAt: 2,
    };
    delete rep.version;

    const saved = await remote.saveOne(rep);

    expect(api.put).not.toHaveBeenCalled();
    const [path, body] = api.post.mock.calls[0];
    expect(path).toBe('/repertoires');
    expect(Object.keys(body).sort()).toEqual([
      'id',
      'liturgicalSeason',
      'moments',
      'name',
      'templateType',
    ]);
    expect(body.moments).toEqual([{ id: 'm1', title: 'Entrada', songIds: ['a', 'b'] }]);
    expect(saved.version).toBe(1);
  });

  it('con version reemplaza con PUT incluyendo la version conocida', async () => {
    api.put.mockResolvedValue({ repertoire: dto({ version: 4 }) });

    const saved = await remote.saveOne(ui({ version: 3 }));

    expect(api.post).not.toHaveBeenCalled();
    const [path, body] = api.put.mock.calls[0];
    expect(path).toBe('/repertoires/r1');
    expect(body.version).toBe(3);
    expect(body).not.toHaveProperty('ownerId');
    expect(body).not.toHaveProperty('access');
    expect(body).not.toHaveProperty('updatedAt');
    expect(saved.version).toBe(4);
  });

  it('un tiempo litúrgico vacío se envía como null', async () => {
    api.put.mockResolvedValue({ repertoire: dto() });
    await remote.saveOne({ ...ui(), liturgicalSeason: undefined });
    expect(api.put.mock.calls[0][1].liturgicalSeason).toBeNull();
  });

  it('un 409 llega tal cual, con el estado actual en details.current', async () => {
    const current = dto({ name: 'Servidor', version: 9 });
    api.put.mockRejectedValue(
      new ApiError('Otra persona modificó este repertorio', 409, { current })
    );
    await expect(remote.saveOne(ui())).rejects.toMatchObject({ status: 409, details: { current } });
  });

  it('un fallo de red se convierte en OfflineError', async () => {
    api.put.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(remote.saveOne(ui())).rejects.toBeInstanceOf(remote.OfflineError);
  });

  it('si el navegador sabe que no hay red ni lo intenta', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(remote.saveOne(ui())).rejects.toBeInstanceOf(remote.OfflineError);
    expect(api.put).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('un error de validación del servidor llega como ApiError, no como sin conexión', async () => {
    api.put.mockRejectedValue(
      new ApiError('Datos inválidos', 400, [{ field: 'name', message: 'x' }])
    );
    const err = await remote.saveOne(ui()).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(remote.isNetworkError(err)).toBe(false);
  });
});

describe('deleteOne', () => {
  it('borra con DELETE', async () => {
    api.del.mockResolvedValue(null);
    await remote.deleteOne('r1');
    expect(api.del).toHaveBeenCalledWith('/repertoires/r1');
  });

  it('sin red lanza OfflineError (por fallo de red o porque el navegador lo sabe)', async () => {
    api.del.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(remote.deleteOne('r1')).rejects.toBeInstanceOf(remote.OfflineError);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    api.del.mockClear();
    await expect(remote.deleteOne('r1')).rejects.toBeInstanceOf(remote.OfflineError);
    expect(api.del).not.toHaveBeenCalled();
  });

  it('un 404 llega tal cual para que quien llama decida', async () => {
    api.del.mockRejectedValue(new ApiError('no existe', 404));
    await expect(remote.deleteOne('r1')).rejects.toMatchObject({ status: 404 });
  });
});

describe('copia sin conexión', () => {
  it('cacheItems guarda una copia plana y clearCache la borra solo del usuario indicado', async () => {
    await remote.cacheItems('7', [ui()]);
    await remote.cacheItems('8', [ui({ id: 'otro' })]);
    expect(idb.store.get('cachedRepertoires:7')).toEqual([ui()]);

    await remote.clearCache('7');

    expect(idb.store.has('cachedRepertoires:7')).toBe(false);
    expect(idb.store.has('cachedRepertoires:8')).toBe(true);
  });

  it('cacheItems no falla si el almacenamiento rechaza (es solo una ayuda)', async () => {
    idb.failPut = true;
    await expect(remote.cacheItems('7', [ui()])).resolves.toBeUndefined();
  });
});

describe('loadOne (repertorio propio o compartido)', () => {
  it('trae uno ajeno y guarda su copia por usuario para presentarlo sin señal', async () => {
    api.get.mockResolvedValue({ repertoire: dto({ id: 'r9', ownerId: '9', access: 'viewer' }) });

    const res = await remote.loadOne('7', 'r9');

    expect(res).toMatchObject({ offline: false, rep: { id: 'r9', access: 'viewer' } });
    await Promise.resolve();
    await Promise.resolve();
    expect(Object.keys(idb.store.get('cachedSharedRepertoires:7'))).toEqual(['r9']);
  });

  it('uno propio no se guarda en la copia de los ajenos', async () => {
    api.get.mockResolvedValue({ repertoire: dto() });
    await remote.loadOne('7', 'r1');
    await Promise.resolve();
    expect(idb.store.has('cachedSharedRepertoires:7')).toBe(false);
  });

  it('sin red sirve la copia con offline:true; sin copia relanza', async () => {
    api.get.mockResolvedValueOnce({ repertoire: dto({ id: 'r9', ownerId: '9', access: 'editor' }) });
    await remote.loadOne('7', 'r9');
    await new Promise((r) => setTimeout(r, 0));

    api.get.mockRejectedValue(new TypeError('Failed to fetch'));
    const res = await remote.loadOne('7', 'r9');
    expect(res.offline).toBe(true);
    expect(res.rep.id).toBe('r9');
    await expect(remote.loadOne('7', 'otro')).rejects.toBeInstanceOf(TypeError);
  });

  it('un 404 del servidor no se disfraza de sin conexión', async () => {
    api.get.mockRejectedValue(new ApiError('Repertorio no encontrado', 404));
    await expect(remote.loadOne('7', 'r9')).rejects.toBeInstanceOf(ApiError);
  });

  it('clearCache borra también la copia de los ajenos', async () => {
    api.get.mockResolvedValue({ repertoire: dto({ id: 'r9', ownerId: '9', access: 'viewer' }) });
    await remote.loadOne('7', 'r9');
    await new Promise((r) => setTimeout(r, 0));
    await remote.clearCache('7');
    expect(idb.store.has('cachedSharedRepertoires:7')).toBe(false);
  });

  it('fromApi conserva en cuántos equipos está (sharedTeams)', () => {
    expect(remote.fromApi(dto({ sharedTeams: 2 })).sharedTeams).toBe(2);
    expect(remote.fromApi(dto()).sharedTeams).toBe(0);
  });
});
