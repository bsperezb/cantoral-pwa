// Vistas de equipos montadas de verdad (Pinia + router en memoria) con la API simulada: agrupación por
// tiempo litúrgico, qué ve cada rol, el sheet de miembros y el de agregar repertorio.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { mountView } from './_mountView.js';

const idb = vi.hoisted(() => ({ store: new Map() }));
vi.mock('../../src/services/apiClient.js', () => ({
  ApiError: class ApiError extends Error {
    constructor(message, status, details) {
      super(message);
      this.status = status;
      this.details = details;
    }
  },
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));
vi.mock('../../src/composables/useIndexedDB.js', () => ({
  STORES: { preferences: 'preferences' },
  useIndexedDB: () => ({
    put: vi.fn(async (_s, v, k) => void idb.store.set(k, v)),
    get: vi.fn(async (_s, k) => idb.store.get(k) ?? null),
    delete: vi.fn(async (_s, k) => void idb.store.delete(k)),
  }),
}));

const { api, ApiError } = await import('../../src/services/apiClient.js');
const TeamDetailView = (await import('../../src/views/TeamDetailView.vue')).default;
const TeamsListView = (await import('../../src/views/TeamsListView.vue')).default;

const stub = { template: '<div />' };
const routes = [
  { path: '/equipos', name: 'teams', component: stub },
  { path: '/equipos/:id', name: 'team-detail', component: stub },
  { path: '/repertorios/:id/presentar', name: 'repertoire-present', component: stub },
  { path: '/repertorios/:id/editar', name: 'repertoire-edit', component: stub },
];

const ME = { id: '7', name: 'Ana', email: 'ana@test.local' };
const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  await nextTick();
};
const entry = (id, season, over = {}) => ({
  id,
  name: `Rep ${id}`,
  templateType: 'mass',
  liturgicalSeason: season,
  momentCount: 3,
  ownerId: '9',
  ownerName: 'Edu',
  addedById: '9',
  updatedAt: '2026-11-30T10:00:00.000Z',
  canRemove: true,
  ...over,
});
const team = (over = {}) => ({
  id: '3',
  name: 'Coro dominical',
  role: 'owner',
  owner: { id: '7', name: 'Ana' },
  members: [
    { userId: '9', name: 'Edu', role: 'editor', email: 'edu@test.local' },
    { userId: '10', name: 'Lola', role: 'viewer', email: 'lola@test.local' },
  ],
  repertoires: [
    entry('r1', 'cuaresma'),
    entry('r2', 'adviento'),
    entry('r3', null),
    entry('r4', 'pascua'),
    entry('r5', 'adviento'),
  ],
  ...over,
});

let mounted;
function serve({ detail = team(), mine = [] } = {}) {
  api.get.mockImplementation(async (path) => {
    if (path === '/auth/me') return { user: ME, roles: [], permissions: [] };
    if (path === '/teams/3') {
      if (detail === 404) throw new ApiError('Equipo no encontrado', 404);
      return { team: detail };
    }
    if (path === '/teams') return { teams: [] };
    if (path === '/repertoires') return { repertoires: mine };
    throw new Error(`GET inesperado ${path}`);
  });
}
async function open(opts) {
  serve(opts);
  mounted = await mountView(TeamDetailView, { path: '/equipos/3', props: { id: '3' }, routes });
  await settle();
  return mounted;
}
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const titles = (el) => [...el.querySelectorAll('.group__title')].map((h) => text(h));
const buttons = (root = document.body) => [...root.querySelectorAll('button')];
const byText = (re, root) => buttons(root).find((b) => re.test(text(b)));

beforeEach(() => {
  vi.clearAllMocks();
  idb.store.clear();
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('TeamDetailView — agrupado por tiempo litúrgico', () => {
  it('ordena por año litúrgico, solo los tiempos con repertorios y "Sin tiempo" al final', async () => {
    const { el } = await open();
    expect(titles(el)).toEqual(['Adviento (2)', 'Cuaresma (1)', 'Pascua (1)', 'Sin tiempo (1)']);
    expect(text(el)).not.toContain('Navidad');
  });

  it('el nombre del tiempo SIEMPRE está escrito y la barra usa los tokens del tiempo', async () => {
    const { el } = await open();
    const adviento = el.querySelector('#tiempo-adviento');
    expect(adviento.style.getPropertyValue('--g-ink')).toBe('var(--season-adviento-ink)');
    expect(adviento.style.getPropertyValue('--g-dot')).toBe('var(--season-adviento-dot)');
    expect(text(adviento.querySelector('.group__title'))).toContain('Adviento');
    const none = el.querySelector('#tiempo-ninguno');
    expect(none.style.getPropertyValue('--g-ink')).toBe(''); // sin tiempo: neutro
  });

  it('la fila de salto lista los mismos tiempos y llama a scrollIntoView de su sección', async () => {
    const { el } = await open();
    const nav = el.querySelector('nav[aria-label="Ir a un tiempo litúrgico"]');
    expect(nav.querySelectorAll('button')).toHaveLength(4);
    const target = el.querySelector('#tiempo-cuaresma');
    target.scrollIntoView = vi.fn();
    byText(/Cuaresma/, nav).click();
    expect(target.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('con un solo tiempo no hay fila de salto', async () => {
    const { el } = await open({ detail: team({ repertoires: [entry('r1', 'pascua')] }) });
    expect(el.querySelector('nav[aria-label="Ir a un tiempo litúrgico"]')).toBeNull();
    expect(titles(el)).toEqual(['Pascua (1)']);
  });

  it('un equipo vacío explica qué hacer (creador) o espera (lectura)', async () => {
    let view = await open({ detail: team({ repertoires: [] }) });
    expect(text(view.el)).toContain('Este equipo aún no tiene repertorios');
    expect(text(view.el)).toContain('Agrega uno de los tuyos');
    expect(byText(/Agregar repertorio/, view.el)).toBeTruthy();
    view.unmount();

    view = await open({ detail: team({ role: 'viewer', repertoires: [] }) });
    expect(text(view.el)).toContain('Cuando alguien agregue repertorios');
    expect(byText(/Agregar repertorio/, view.el)).toBeUndefined();
  });

  it('un equipo inexistente o ajeno (404) lleva a la lista de equipos', async () => {
    const { router } = await open({ detail: 404 });
    expect(router.currentRoute.value.name).toBe('teams');
  });
});

describe('TeamDetailView — qué ve cada rol', () => {
  it('creador: agrega, "+" por tiempo, miembros, renombrar y eliminar; Editar y Quitar en todo', async () => {
    const { el } = await open();
    expect(byText(/^Agregar repertorio$/, el)).toBeTruthy();
    expect(el.querySelectorAll('.group__add')).toHaveLength(3); // no hay "+" en "Sin tiempo"
    expect(byText(/Miembros \(3\)/, el)).toBeTruthy();
    expect(byText(/Renombrar equipo/, el)).toBeTruthy();
    expect(byText(/Eliminar equipo/, el)).toBeTruthy();
    expect(buttons(el).filter((b) => /^Editar$/.test(text(b)))).toHaveLength(5);
    expect(buttons(el).filter((b) => /^Quitar$/.test(text(b)))).toHaveLength(5);
  });

  it('editor: agrega y edita, pero no gestiona el equipo', async () => {
    const { el } = await open({ detail: team({ role: 'editor' }) });
    expect(byText(/^Agregar repertorio$/, el)).toBeTruthy();
    expect(byText(/Renombrar equipo/, el)).toBeUndefined();
    expect(byText(/Eliminar equipo/, el)).toBeUndefined();
    expect(buttons(el).filter((b) => /^Editar$/.test(text(b)))).toHaveLength(5);
  });

  it('lectura: solo presenta; edita/quita únicamente lo que es suyo', async () => {
    const detail = team({
      role: 'viewer',
      repertoires: [
        entry('r1', 'pascua', { canRemove: false }),
        entry('r2', 'pascua', { ownerId: '7', ownerName: 'Ana', canRemove: true }), // lo agregó antes de bajarle el rol
      ],
    });
    const { el } = await open({ detail });
    expect(byText(/^Agregar repertorio$/, el)).toBeUndefined();
    expect(el.querySelectorAll('.group__add')).toHaveLength(0);
    expect(buttons(el).filter((b) => /Presentar/.test(text(b)))).toHaveLength(2);
    expect(buttons(el).filter((b) => /^Editar$/.test(text(b)))).toHaveLength(1);
    expect(buttons(el).filter((b) => /^Quitar$/.test(text(b)))).toHaveLength(1);
    expect(text(el)).toContain('Tuyo');
    expect(text(el)).toContain('De Edu');
  });

  it('Presentar y Editar conservan de qué equipo vienen (?team=)', async () => {
    const { el, router } = await open({ detail: team({ repertoires: [entry('r1', 'pascua')] }) });
    byText(/Presentar/, el).click();
    await settle();
    expect(router.currentRoute.value.fullPath).toBe('/repertorios/r1/presentar?team=3');
    byText(/^Editar$/, el).click();
    await settle();
    expect(router.currentRoute.value.fullPath).toBe('/repertorios/r1/editar?team=3');
  });

  it('quitar del equipo pide confirmación y dice de quién sigue siendo', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.del.mockResolvedValue(undefined);
    const { el } = await open({ detail: team({ repertoires: [entry('r1', 'pascua')] }) });

    byText(/^Quitar$/, el).click();
    await settle();

    expect(confirm.mock.calls[0][0]).toContain('Seguirá en la cuenta de Edu');
    expect(api.del).toHaveBeenCalledWith('/teams/3/repertoires/r1');
  });

  it('si no confirma, no quita nada', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { el } = await open({ detail: team({ repertoires: [entry('r1', 'pascua')] }) });
    byText(/^Quitar$/, el).click();
    await settle();
    expect(api.del).not.toHaveBeenCalled();
  });
});

describe('TeamMembersSheet', () => {
  it('el creador ve el formulario (correo + permiso), los correos y puede cambiar roles', async () => {
    const { el } = await open();
    byText(/Miembros \(3\)/, el).click();
    await settle();

    const sheet = document.querySelector('[role="dialog"]');
    expect(sheet.querySelector('input[type="email"]')).toBeTruthy();
    expect(sheet.querySelector('input[value="viewer"]').checked).toBe(true); // Lectura por defecto
    expect(text(sheet)).toContain('edu@test.local');
    expect(text(sheet)).toContain('Creador');
    expect(sheet.querySelectorAll('select')).toHaveLength(2);
    expect(byText(/Salir del equipo/, sheet)).toBeUndefined();
  });

  it('agregar por correo manda el permiso elegido; un correo desconocido muestra el error junto al campo', async () => {
    const { el } = await open();
    byText(/Miembros \(3\)/, el).click();
    await settle();
    const sheet = document.querySelector('[role="dialog"]');
    const input = sheet.querySelector('input[type="email"]');
    input.value = 'nadie@test.local';
    input.dispatchEvent(new Event('input'));
    sheet.querySelector('input[value="editor"]').click();
    api.post.mockRejectedValue(new ApiError('No hay un usuario registrado con ese correo', 404));

    sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();

    expect(api.post).toHaveBeenCalledWith('/teams/3/members', {
      email: 'nadie@test.local',
      role: 'editor',
    });
    const err = sheet.querySelector('#member-error');
    expect(err.getAttribute('role')).toBe('alert');
    expect(text(err)).toBe('No hay un usuario registrado con ese correo');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('member-error');
  });

  it('cambiar el rol de alguien llama al servidor', async () => {
    api.patch.mockResolvedValue({ member: {} });
    const { el } = await open();
    byText(/Miembros \(3\)/, el).click();
    await settle();
    const select = document.querySelector('select[aria-label="Permiso de Lola"]');
    select.value = 'editor';
    select.dispatchEvent(new Event('change'));
    await settle();
    expect(api.patch).toHaveBeenCalledWith('/teams/3/members/10', { role: 'editor' });
  });

  it('quitar a alguien avisa de qué pasa con sus repertorios', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.del.mockResolvedValue(undefined);
    const { el } = await open();
    byText(/Miembros \(3\)/, el).click();
    await settle();
    document.querySelector('button[aria-label="Quitar a Edu del equipo"]').click();
    await settle();
    expect(confirm.mock.calls[0][0]).toContain('seguirán en su cuenta');
    expect(api.del).toHaveBeenCalledWith('/teams/3/members/9');
  });

  it('un miembro NO ve el formulario ni los correos y puede salir del equipo', async () => {
    const detail = team({
      role: 'viewer',
      members: [
        { userId: '9', name: 'Edu', role: 'editor' },
        { userId: '7', name: 'Ana', role: 'viewer' },
      ],
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.del.mockResolvedValue(undefined);
    const { el, router } = await open({ detail });
    byText(/Miembros \(3\)/, el).click();
    await settle();

    const sheet = document.querySelector('[role="dialog"]');
    expect(sheet.querySelector('input[type="email"]')).toBeNull();
    expect(sheet.querySelectorAll('select')).toHaveLength(0);
    expect(text(sheet)).toContain('Edición'); // ve los permisos como texto
    byText(/Salir del equipo/, sheet).click();
    await settle();

    expect(api.del).toHaveBeenCalledWith('/teams/3/members/7'); // sale con su propio id
    expect(router.currentRoute.value.name).toBe('teams');
  });
});

describe('TeamAddRepertoireSheet', () => {
  const mine = [
    {
      id: 'm1',
      name: 'Sin tiempo',
      templateType: 'mass',
      liturgicalSeason: null,
      version: 1,
      ownerId: '7',
      access: 'owner',
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T10:00:00.000Z',
      moments: [],
    },
    {
      id: 'm2',
      name: 'De Cuaresma',
      templateType: 'mass',
      liturgicalSeason: 'cuaresma',
      version: 2,
      ownerId: '7',
      access: 'owner',
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T11:00:00.000Z',
      moments: [],
    },
    {
      id: 'r1', // ya está en el equipo
      name: 'Rep r1',
      templateType: 'mass',
      liturgicalSeason: 'pascua',
      version: 1,
      ownerId: '7',
      access: 'owner',
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T09:00:00.000Z',
      moments: [],
    },
  ];
  const detail = () => team({ repertoires: [entry('r1', 'pascua', { ownerId: '7' })] });

  async function openSheet(preset) {
    const view = await open({ detail: detail(), mine });
    (preset
      ? view.el.querySelector('.group__add')
      : byText(/^Agregar repertorio$/, view.el)
    ).click();
    await settle();
    return document.querySelector('[role="dialog"]');
  }
  const choose = async (sheet, id) => {
    [...sheet.querySelectorAll('input[name="repertoire"]')]
      .find((i) => i.closest('label').textContent.includes(id))
      .click();
    await settle();
  };

  it('ofrece solo MIS repertorios que aún no están en el equipo', async () => {
    const sheet = await openSheet();
    const names = [...sheet.querySelectorAll('.option__name')].map(text);
    expect(names).toEqual(['De Cuaresma', 'Sin tiempo']);
  });

  it('sin tiempo propio obliga a elegir uno y lo manda al servidor', async () => {
    api.post.mockResolvedValue({
      repertoire: { id: 'm1', liturgicalSeason: 'adviento', version: 2 },
    });
    const sheet = await openSheet();
    await choose(sheet, 'Sin tiempo');
    const submit = byText(/Agregar al equipo/, sheet);
    expect(submit.disabled).toBe(true);
    expect(text(sheet)).toContain('se guardará también en el repertorio');

    const select = sheet.querySelector('#team-season');
    select.value = 'adviento';
    select.dispatchEvent(new Event('change'));
    await settle();
    expect(submit.disabled).toBe(false);
    sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();

    expect(api.post).toHaveBeenCalledWith('/teams/3/repertoires', {
      repertoireId: 'm1',
      liturgicalSeason: 'adviento',
    });
    // se cierra al terminar (la transición de salida tarda unos fotogramas)
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  });

  it('con tiempo propio lo preselecciona y NO lo reenvía si no lo cambia', async () => {
    api.post.mockResolvedValue({
      repertoire: { id: 'm2', liturgicalSeason: 'cuaresma', version: 2 },
    });
    const sheet = await openSheet();
    await choose(sheet, 'De Cuaresma');
    expect(sheet.querySelector('#team-season').value).toBe('cuaresma');
    sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(api.post).toHaveBeenCalledWith('/teams/3/repertoires', { repertoireId: 'm2' });
  });

  it('si cambia el tiempo de uno que ya tenía, avisa de que cambia también en su cuenta', async () => {
    const sheet = await openSheet();
    await choose(sheet, 'De Cuaresma');
    const select = sheet.querySelector('#team-season');
    select.value = 'navidad';
    select.dispatchEvent(new Event('change'));
    await settle();
    expect(text(sheet)).toContain('Cambiarás el tiempo de este repertorio');
  });

  it('el "+" de una sección propone ese tiempo', async () => {
    const sheet = await openSheet(true);
    await choose(sheet, 'Sin tiempo');
    expect(sheet.querySelector('#team-season').value).toBe('pascua');
  });

  it('si el servidor rechaza, el error se ve en el sheet y no se cierra', async () => {
    api.post.mockRejectedValue(new ApiError('Ese repertorio ya está en el equipo', 409));
    const sheet = await openSheet();
    await choose(sheet, 'De Cuaresma');
    sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(text(sheet.querySelector('.error'))).toBe('Ese repertorio ya está en el equipo');
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });
});

describe('TeamsListView', () => {
  it('lista los equipos con su rol escrito, y crea uno nuevo yendo a su detalle', async () => {
    api.get.mockImplementation(async (path) => {
      if (path === '/auth/me') return { user: ME, roles: [], permissions: [] };
      if (path === '/teams')
        return {
          teams: [
            {
              id: '3',
              name: 'Coro',
              role: 'owner',
              ownerName: 'Ana',
              memberCount: 3,
              repertoireCount: 1,
              updatedAt: '2026-11-30T10:00:00.000Z',
            },
            {
              id: '4',
              name: 'Jóvenes',
              role: 'viewer',
              ownerName: 'Edu',
              memberCount: 1,
              repertoireCount: 0,
              updatedAt: '2026-11-30T10:00:00.000Z',
            },
          ],
        };
      throw new Error(`GET inesperado ${path}`);
    });
    mounted = await mountView(TeamsListView, { path: '/equipos', routes });
    await settle();
    const { el } = mounted;

    const cards = [...el.querySelectorAll('.team')].map(text);
    expect(cards[0]).toContain('Coro');
    expect(cards[0]).toContain('Creador');
    expect(cards[0]).toContain('3 personas · 1 repertorio');
    expect(cards[1]).toContain('Lectura');
    expect(cards[1]).toContain('De Edu');

    api.post.mockResolvedValue({ team: team({ id: '9', name: 'Nuevo' }) });
    byText(/Crear equipo/, el).click();
    await settle();
    const sheet = document.querySelector('[role="dialog"]');
    const input = sheet.querySelector('#team-name');
    input.value = '  Nuevo  ';
    input.dispatchEvent(new Event('input'));
    sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();

    expect(api.post).toHaveBeenCalledWith('/teams', { name: 'Nuevo' });
    expect(mounted.router.currentRoute.value.fullPath).toBe('/equipos/9');
  });

  it('sin equipos explica para qué sirven', async () => {
    api.get.mockImplementation(async (path) =>
      path === '/auth/me' ? { user: ME, roles: [], permissions: [] } : { teams: [] }
    );
    mounted = await mountView(TeamsListView, { path: '/equipos', routes });
    await settle();
    expect(text(mounted.el)).toContain('Aún no tienes equipos');
  });

  it('un error al crear (p. ej. límite) se muestra junto al campo', async () => {
    api.get.mockImplementation(async (path) =>
      path === '/auth/me' ? { user: ME, roles: [], permissions: [] } : { teams: [] }
    );
    api.post.mockRejectedValue(new ApiError('Alcanzaste el máximo de 20 equipos', 400));
    mounted = await mountView(TeamsListView, { path: '/equipos', routes });
    await settle();
    byText(/Crear equipo/, mounted.el).click();
    await settle();
    const sheet = document.querySelector('[role="dialog"]');
    const input = sheet.querySelector('#team-name');
    input.value = 'Otro';
    input.dispatchEvent(new Event('input'));
    sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(text(sheet.querySelector('#team-name-error'))).toBe(
      'Alcanzaste el máximo de 20 equipos'
    );
    expect(mounted.router.currentRoute.value.name).toBe('teams'); // no navega
  });
});
