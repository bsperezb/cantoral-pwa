import { describe, it, expect, vi, beforeEach } from 'vitest';

const { idb } = vi.hoisted(() => ({ idb: { store: new Map() } }));

vi.mock('../../src/services/apiClient.js', () => {
  class ApiError extends Error {
    constructor(message, status, details) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.details = details;
    }
  }
  return {
    ApiError,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
  };
});
vi.mock('../../src/composables/useIndexedDB.js', () => ({
  STORES: { preferences: 'preferences' },
  useIndexedDB: () => ({
    put: vi.fn(async (_s, v, k) => void idb.store.set(k, v)),
    get: vi.fn(async (_s, k) => idb.store.get(k) ?? null),
    delete: vi.fn(async (_s, k) => void idb.store.delete(k)),
  }),
}));

const { api, ApiError } = await import('../../src/services/apiClient.js');
const teamsApi = await import('../../src/services/teamsApi.js');
const { OfflineError } = await import('../../src/services/repertoireRemote.js');

const settle = () => new Promise((r) => setTimeout(r, 0));
const TEAM = { id: '3', name: 'Coro', role: 'owner', members: [], repertoires: [] };

beforeEach(() => {
  vi.clearAllMocks();
  idb.store.clear();
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});

describe('lecturas con copia sin conexión', () => {
  it('la lista se guarda por usuario y sin red se sirve con offline:true', async () => {
    api.get.mockResolvedValueOnce({ teams: [{ id: '3', name: 'Coro' }] });
    expect(await teamsApi.listTeams('7')).toEqual({
      teams: [{ id: '3', name: 'Coro' }],
      offline: false,
    });
    await settle();

    api.get.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await teamsApi.listTeams('7')).toEqual({
      teams: [{ id: '3', name: 'Coro' }],
      offline: true,
    });
    await expect(teamsApi.listTeams('8')).rejects.toBeInstanceOf(TypeError); // otra cuenta: sin copia
  });

  it('el detalle se guarda por equipo y la copia de la lista no lo pisa', async () => {
    api.get.mockResolvedValueOnce({ team: TEAM });
    await teamsApi.getTeam('7', '3');
    await settle();
    api.get.mockResolvedValueOnce({ teams: [] });
    await teamsApi.listTeams('7');
    await settle();

    api.get.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await teamsApi.getTeam('7', '3')).toEqual({ team: TEAM, offline: true });
    await expect(teamsApi.getTeam('7', '99')).rejects.toBeInstanceOf(TypeError);
  });

  it('un 404 del servidor no se disfraza de sin conexión (aunque haya copia)', async () => {
    api.get.mockResolvedValueOnce({ team: TEAM });
    await teamsApi.getTeam('7', '3');
    await settle();
    api.get.mockRejectedValue(new ApiError('Equipo no encontrado', 404));
    await expect(teamsApi.getTeam('7', '3')).rejects.toBeInstanceOf(ApiError);
  });

  it('clearCache borra la copia del usuario', async () => {
    api.get.mockResolvedValueOnce({ teams: [] });
    await teamsApi.listTeams('7');
    await settle();
    expect(idb.store.has('cachedTeams:7')).toBe(true);
    await teamsApi.clearCache('7');
    expect(idb.store.has('cachedTeams:7')).toBe(false);
  });
});

describe('escrituras', () => {
  it('sin red no se intentan: OfflineError y ninguna petición', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    await expect(teamsApi.createTeam('Coro')).rejects.toBeInstanceOf(OfflineError);
    await expect(teamsApi.removeMember('3', '9')).rejects.toBeInstanceOf(OfflineError);
    expect(api.post).not.toHaveBeenCalled();
    expect(api.del).not.toHaveBeenCalled();
  });

  it('un fallo de fetch en una escritura se vuelve OfflineError; un ApiError se conserva', async () => {
    api.post.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(teamsApi.createTeam('Coro')).rejects.toBeInstanceOf(OfflineError);
    api.post.mockRejectedValueOnce(new ApiError('Máximo', 400));
    await expect(teamsApi.createTeam('Coro')).rejects.toBeInstanceOf(ApiError);
  });

  it('manda el cuerpo y las rutas esperadas', async () => {
    api.post.mockResolvedValue({ team: TEAM, member: { userId: '9' }, repertoire: { id: 'r' } });
    api.patch.mockResolvedValue({ team: TEAM, member: { userId: '9', role: 'editor' } });
    api.del.mockResolvedValue(undefined);

    await teamsApi.createTeam('Coro');
    await teamsApi.addMember('3', { email: 'a@b.co', role: 'viewer' });
    await teamsApi.addRepertoire('3', { repertoireId: 'r', liturgicalSeason: 'adviento' });
    await teamsApi.addRepertoire('3', { repertoireId: 'r' });
    await teamsApi.renameTeam('3', 'Nuevo');
    await teamsApi.setMemberRole('3', '9', 'editor');
    await teamsApi.removeMember('3', '9');
    await teamsApi.removeRepertoire('3', 'r');
    await teamsApi.deleteTeam('3');

    expect(api.post.mock.calls).toEqual([
      ['/teams', { name: 'Coro' }],
      ['/teams/3/members', { email: 'a@b.co', role: 'viewer' }],
      ['/teams/3/repertoires', { repertoireId: 'r', liturgicalSeason: 'adviento' }],
      ['/teams/3/repertoires', { repertoireId: 'r' }], // sin tiempo en el cuerpo: no toca el repertorio
    ]);
    expect(api.patch.mock.calls).toEqual([
      ['/teams/3', { name: 'Nuevo' }],
      ['/teams/3/members/9', { role: 'editor' }],
    ]);
    expect(api.del.mock.calls.map((c) => c[0])).toEqual([
      '/teams/3/members/9',
      '/teams/3/repertoires/r',
      '/teams/3',
    ]);
  });
});
