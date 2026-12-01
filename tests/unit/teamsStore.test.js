import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

vi.mock('../../src/services/teamsApi.js', () => ({
  listTeams: vi.fn(),
  getTeam: vi.fn(),
  createTeam: vi.fn(),
  renameTeam: vi.fn(),
  deleteTeam: vi.fn(),
  addMember: vi.fn(),
  setMemberRole: vi.fn(),
  removeMember: vi.fn(),
  addRepertoire: vi.fn(),
  removeRepertoire: vi.fn(),
  clearCache: vi.fn(),
}));

const api = await import('../../src/services/teamsApi.js');
const { ApiError } = await import('../../src/services/apiClient.js');
const { OfflineError } = await import('../../src/services/repertoireRemote.js');
const { useAuthStore } = await import('../../src/stores/auth.store.js');
const { useRepertoiresStore } = await import('../../src/stores/repertoires.store.js');
const { useTeamsStore } = await import('../../src/stores/teams.store.js');

const ME = { id: '7', name: 'Ana', email: 'ana@test.local', roles: [], permissions: [] };
const summary = (over = {}) => ({
  id: '3',
  name: 'Coro',
  role: 'owner',
  ownerName: 'Ana',
  memberCount: 1,
  repertoireCount: 0,
  updatedAt: '2026-11-30T10:00:00.000Z',
  ...over,
});
const detail = (over = {}) => ({
  id: '3',
  name: 'Coro',
  role: 'owner',
  owner: { id: '7', name: 'Ana' },
  members: [],
  repertoires: [],
  ...over,
});

let store;
let auth;
const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
  await nextTick();
};

function setup(user = ME) {
  setActivePinia(createPinia());
  auth = useAuthStore();
  vi.spyOn(auth, 'ensureLoaded').mockImplementation(async () => auth.user);
  auth.user = user;
  store = useTeamsStore();
}

beforeEach(() => {
  vi.clearAllMocks();
  api.clearCache.mockResolvedValue();
});
afterEach(() => vi.restoreAllMocks());

describe('carga', () => {
  it('lista los equipos y los ordena: primero los que creaste, luego el más reciente', async () => {
    setup();
    api.listTeams.mockResolvedValue({
      teams: [
        summary({ id: '1', role: 'viewer', updatedAt: '2026-11-30T12:00:00.000Z' }),
        summary({ id: '2', role: 'owner', updatedAt: '2026-11-01T12:00:00.000Z' }),
        summary({ id: '4', role: 'owner', updatedAt: '2026-11-20T12:00:00.000Z' }),
        summary({ id: '5', role: 'editor' }),
      ],
      offline: false,
    });

    await store.load();

    expect(api.listTeams).toHaveBeenCalledWith('7');
    expect(store.sorted.map((t) => t.id)).toEqual(['4', '2', '5', '1']);
    expect(store.loaded).toBe(true);
    expect(store.offline).toBe(false);
  });

  it('sin sesión no pide nada', async () => {
    setup(null);
    await store.load();
    expect(api.listTeams).not.toHaveBeenCalled();
    expect(store.teams).toEqual([]);
    expect(store.loaded).toBe(true);
  });

  it('sin red y sin copia muestra el aviso de carga y marca offline', async () => {
    setup();
    api.listTeams.mockRejectedValue(new TypeError('Failed to fetch'));
    await store.load();
    expect(store.loadError).toMatch(/No se pudieron cargar tus equipos/);
    expect(store.offline).toBe(true);
    expect(store.loaded).toBe(true);
  });

  it('con la copia sin conexión conserva la lista y marca offline sin error', async () => {
    setup();
    api.listTeams.mockResolvedValue({ teams: [summary()], offline: true });
    await store.load();
    expect(store.teams).toHaveLength(1);
    expect(store.offline).toBe(true);
    expect(store.loadError).toBe('');
  });

  it('fetchTeam: el detalle queda en `current`; un 404 devuelve null SIN error de carga', async () => {
    setup();
    api.getTeam.mockResolvedValueOnce({ team: detail(), offline: false });
    expect(await store.fetchTeam('3')).toMatchObject({ id: '3' });
    expect(store.current.id).toBe('3');

    api.getTeam.mockRejectedValueOnce(new ApiError('Equipo no encontrado', 404));
    expect(await store.fetchTeam('3')).toBeNull();
    expect(store.current).toBeNull();
    expect(store.loadError).toBe('');
  });

  it('fetchTeam: un fallo de red sin copia sí muestra error', async () => {
    setup();
    api.getTeam.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await store.fetchTeam('3')).toBeNull();
    expect(store.loadError).toMatch(/No se pudieron cargar/);
  });
});

describe('escrituras (pesimistas: esperan al servidor y luego recargan el detalle)', () => {
  beforeEach(() => {
    setup();
    api.getTeam.mockResolvedValue({ team: detail(), offline: false });
  });

  it('crear devuelve el equipo y recarga la lista', async () => {
    api.createTeam.mockResolvedValue(detail({ id: '9', name: 'Nuevo' }));
    api.listTeams.mockResolvedValue({ teams: [summary({ id: '9' })], offline: false });

    const team = await store.createTeam('Nuevo');

    expect(team.id).toBe('9');
    expect(api.listTeams).toHaveBeenCalled();
    expect(store.teams.map((t) => t.id)).toEqual(['9']);
  });

  it('agregar miembro, cambiar rol, quitar y renombrar recargan el detalle', async () => {
    api.addMember.mockResolvedValue({});
    api.setMemberRole.mockResolvedValue({});
    api.removeMember.mockResolvedValue();
    api.renameTeam.mockResolvedValue({});

    await store.addMember('3', { email: 'a@b.co', role: 'viewer' });
    await store.setMemberRole('3', '9', 'editor');
    await store.removeMember('3', '9');
    await store.renameTeam('3', 'Otro');

    expect(api.addMember).toHaveBeenCalledWith('3', { email: 'a@b.co', role: 'viewer' });
    expect(api.setMemberRole).toHaveBeenCalledWith('3', '9', 'editor');
    expect(api.removeMember).toHaveBeenCalledWith('3', '9');
    expect(api.renameTeam).toHaveBeenCalledWith('3', 'Otro');
    expect(api.getTeam).toHaveBeenCalledTimes(4);
  });

  it('un error del servidor queda en actionError (junto al campo) y se relanza', async () => {
    api.addMember.mockRejectedValue(
      new ApiError('No hay un usuario registrado con ese correo', 404)
    );

    await expect(store.addMember('3', { email: 'x@y.co', role: 'viewer' })).rejects.toBeInstanceOf(
      ApiError
    );

    expect(store.actionError).toBe('No hay un usuario registrado con ese correo');
    expect(store.busy).toBe(false);
    expect(api.getTeam).not.toHaveBeenCalled(); // no recarga tras un fallo
    store.dismissError();
    expect(store.actionError).toBe('');
  });

  it('sin conexión explica que hace falta internet', async () => {
    api.createTeam.mockRejectedValue(new OfflineError());
    await expect(store.createTeam('X')).rejects.toBeInstanceOf(OfflineError);
    expect(store.actionError).toMatch(/necesitas internet/);
  });

  it('el estado ocupado se activa durante la escritura y se apaga siempre', async () => {
    let release;
    api.deleteTeam.mockReturnValue(new Promise((r) => (release = r)));
    const p = store.deleteTeam('3');
    await flush();
    expect(store.busy).toBe(true);
    release();
    await p;
    expect(store.busy).toBe(false);
  });

  it('eliminar o salir quitan el equipo de la lista y limpian el detalle', async () => {
    api.listTeams.mockResolvedValue({ teams: [summary(), summary({ id: '4' })], offline: false });
    await store.load();
    await store.fetchTeam('3');
    api.deleteTeam.mockResolvedValue();
    api.removeMember.mockResolvedValue();

    await store.deleteTeam('3');
    expect(store.teams.map((t) => t.id)).toEqual(['4']);
    expect(store.current).toBeNull();

    await store.fetchTeam('3');
    await store.leave('4');
    expect(api.removeMember).toHaveBeenCalledWith('4', '7'); // sale con su propio id
    expect(store.teams).toEqual([]);
    // `leave` NO limpia el detalle: el sheet que lo llama debe seguir montado para navegar después.
    expect(store.current).not.toBeNull();
  });

  it('agregar un repertorio con tiempo lo refleja en el store de repertorios', async () => {
    const reps = useRepertoiresStore();
    reps.items.push({
      id: 'r1',
      name: 'Misa',
      templateType: 'mass',
      liturgicalSeason: null,
      version: 1,
      moments: [],
    });
    api.addRepertoire.mockResolvedValue({ id: 'r1', liturgicalSeason: 'adviento', version: 2 });

    await store.addRepertoire('3', { repertoireId: 'r1', liturgicalSeason: 'adviento' });

    expect(api.addRepertoire).toHaveBeenCalledWith('3', {
      repertoireId: 'r1',
      liturgicalSeason: 'adviento',
    });
    expect(reps.getById('r1')).toMatchObject({ liturgicalSeason: 'adviento', version: 2 });
    expect(api.getTeam).toHaveBeenCalled();
  });

  it('quitar un repertorio recarga el detalle', async () => {
    api.removeRepertoire.mockResolvedValue();
    await store.removeRepertoire('3', 'r1');
    expect(api.removeRepertoire).toHaveBeenCalledWith('3', 'r1');
    expect(api.getTeam).toHaveBeenCalledTimes(1);
  });
});

describe('sesión', () => {
  it('al cerrar sesión se vacía todo y se borra la copia del usuario anterior', async () => {
    setup();
    api.listTeams.mockResolvedValue({ teams: [summary()], offline: false });
    api.getTeam.mockResolvedValue({ team: detail(), offline: false });
    await store.load();
    await store.fetchTeam('3');

    auth.user = null;
    await flush();

    expect(store.teams).toEqual([]);
    expect(store.current).toBeNull();
    expect(store.loaded).toBe(false);
    expect(api.clearCache).toHaveBeenCalledWith('7');
  });

  it('al cambiar de usuario no se ven los equipos del anterior', async () => {
    setup();
    api.listTeams.mockResolvedValue({ teams: [summary()], offline: false });
    await store.load();

    auth.user = { ...ME, id: '8' };
    await flush();

    expect(store.teams).toEqual([]);
    expect(api.clearCache).toHaveBeenCalledWith('7');
  });
});
