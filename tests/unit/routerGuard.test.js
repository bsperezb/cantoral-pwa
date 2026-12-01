import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

vi.mock('../../src/views/TeamsListView.vue', () => ({ default: { template: '<div />' } }));
vi.mock('../../src/views/TeamDetailView.vue', () => ({ default: { template: '<div />' } }));

const { router } = await import('../../src/router/index.js');
const { useAuthStore } = await import('../../src/stores/auth.store.js');

let auth;
function setup(user) {
  setActivePinia(createPinia());
  auth = useAuthStore();
  vi.spyOn(auth, 'ensureLoaded').mockImplementation(async () => auth.user);
  auth.user = user;
}
const go = async (path) => {
  await router.push('/'); // punto de partida conocido
  await router.push(path);
  return router.currentRoute.value;
};

beforeEach(() => vi.restoreAllMocks());

describe('guard de rutas con meta.requiresAuth', () => {
  it('sin sesión, /equipos y /equipos/:id llevan al Home', async () => {
    setup(null);
    expect((await go('/equipos')).name).toBe('home');
    expect((await go('/equipos/3')).name).toBe('home');
  });

  it('con sesión (sin permisos especiales) entra a los equipos', async () => {
    setup({ id: '7', name: 'Ana', roles: [], permissions: [] });
    expect((await go('/equipos')).name).toBe('teams');
    expect((await go('/equipos/3')).name).toBe('team-detail');
    expect(router.currentRoute.value.params.id).toBe('3');
  });

  it('espera a conocer la sesión antes de decidir (deep link)', async () => {
    setup(null);
    auth.ensureLoaded.mockImplementation(async () => {
      auth.user = { id: '7', name: 'Ana', roles: [], permissions: [] }; // la sesión llega tarde
      return auth.user;
    });
    expect((await go('/equipos')).name).toBe('teams');
  });

  it('las rutas con requiresPermission siguen igual', async () => {
    setup({ id: '7', name: 'Ana', roles: [], permissions: [] });
    expect((await go('/usuarios')).name).toBe('home');
    auth.user = { id: '7', name: 'Ana', roles: [], permissions: ['users:manage'] };
    expect((await go('/usuarios')).name).toBe('users-admin');
  });

  it('las rutas públicas no esperan la sesión', async () => {
    setup(null);
    expect((await go('/repertorios')).name).toBe('repertoires');
    expect(auth.ensureLoaded).not.toHaveBeenCalled();
  });
});
