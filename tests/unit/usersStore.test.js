import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { api } from '../../src/services/apiClient.js';
import { useUsersStore } from '../../src/stores/users.store.js';

vi.mock('../../src/services/apiClient.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const BACKEND_USER = {
  id: '2',
  name: 'Editora',
  email: 'editora@test.local',
  isActive: true,
  createdAt: '2026-07-01T00:00:00Z',
  roles: [{ name: 'creador-editor', permissions: [] }],
};

const BACKEND_ROLE = {
  name: 'creador-editor',
  description: 'Crear y editar cantos',
  permissions: [{ code: 'songs:read' }, { code: 'songs:create' }, { code: 'songs:edit' }],
};

describe('users.store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('load trae usuarios y roles mapeados al shape de la UI', async () => {
    api.get.mockImplementation((path) =>
      path === '/users'
        ? Promise.resolve({ users: [BACKEND_USER] })
        : Promise.resolve({ roles: [BACKEND_ROLE] })
    );
    const store = useUsersStore();

    await store.load();

    expect(store.users).toEqual([
      {
        id: '2',
        name: 'Editora',
        email: 'editora@test.local',
        isActive: true,
        roles: ['creador-editor'],
        createdAt: '2026-07-01T00:00:00Z',
      },
    ]);
    expect(store.roles).toEqual([
      {
        name: 'creador-editor',
        description: 'Crear y editar cantos',
        permissions: ['songs:read', 'songs:create', 'songs:edit'],
      },
    ]);
    expect(store.error).toBeNull();
  });

  it('load deja mensaje de error si la API falla', async () => {
    api.get.mockRejectedValue(new Error('boom'));
    const store = useUsersStore();

    await store.load();

    expect(store.error).toBe('boom');
    expect(store.loading).toBe(false);
  });

  it('createUser agrega el usuario devuelto al inicio de la lista', async () => {
    api.post.mockResolvedValue({ user: BACKEND_USER });
    const store = useUsersStore();

    await store.createUser({
      email: 'editora@test.local',
      name: 'Editora',
      password: 'Password123!',
      roles: ['creador-editor'],
    });

    expect(api.post).toHaveBeenCalledWith('/users', {
      email: 'editora@test.local',
      name: 'Editora',
      password: 'Password123!',
      roles: ['creador-editor'],
    });
    expect(store.users[0].email).toBe('editora@test.local');
  });

  it('setActive reemplaza la fila existente sin duplicarla', async () => {
    api.get.mockImplementation((path) =>
      path === '/users'
        ? Promise.resolve({ users: [BACKEND_USER] })
        : Promise.resolve({ roles: [] })
    );
    api.patch.mockResolvedValue({ user: { ...BACKEND_USER, isActive: false } });
    const store = useUsersStore();
    await store.load();

    await store.setActive('2', false);

    expect(api.patch).toHaveBeenCalledWith('/users/2/status', { isActive: false });
    expect(store.users).toHaveLength(1);
    expect(store.users[0].isActive).toBe(false);
  });

  it('setRoles actualiza los roles de la fila', async () => {
    api.get.mockImplementation((path) =>
      path === '/users'
        ? Promise.resolve({ users: [BACKEND_USER] })
        : Promise.resolve({ roles: [] })
    );
    api.put.mockResolvedValue({
      user: { ...BACKEND_USER, roles: [{ name: 'admin' }] },
    });
    const store = useUsersStore();
    await store.load();

    await store.setRoles('2', ['admin']);

    expect(api.put).toHaveBeenCalledWith('/users/2/roles', { roles: ['admin'] });
    expect(store.users[0].roles).toEqual(['admin']);
  });

  it('resetPassword llama al endpoint correcto', async () => {
    api.patch.mockResolvedValue(undefined);
    const store = useUsersStore();

    await store.resetPassword('2', 'NuevaClave123');

    expect(api.patch).toHaveBeenCalledWith('/users/2/password', { password: 'NuevaClave123' });
  });
});
