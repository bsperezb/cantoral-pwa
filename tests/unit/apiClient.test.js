import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError } from '../../src/services/apiClient.js';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Simula el backend: el access token está vencido hasta que se llama a /auth/refresh.
 * El refresh rota el token: reusar el viejo (2º refresh) responde 401, como hace el backend.
 */
function fakeBackend() {
  const state = { refreshCalls: 0, accessValid: false, refreshTokenFresh: true };
  const handler = vi.fn(async (url) => {
    const path = String(url).replace(/^.*\/api\/v1/, '');
    if (path === '/auth/refresh') {
      state.refreshCalls += 1;
      if (!state.refreshTokenFresh) return json(401, { error: { message: 'Refresh reutilizado' } });
      state.refreshTokenFresh = false;
      state.accessValid = true;
      return json(200, { ok: true });
    }
    if (!state.accessValid) return json(401, { error: { message: 'Token vencido' } });
    return json(200, { path });
  });
  return { state, handler };
}

describe('apiClient', () => {
  beforeEach(() => vi.stubGlobal('fetch', undefined));
  afterEach(() => vi.unstubAllGlobals());

  it('401 simultáneos comparten UN solo refresh y todas las peticiones se reintentan', async () => {
    const { state, handler } = fakeBackend();
    vi.stubGlobal('fetch', handler);

    const [users, roles] = await Promise.all([api.get('/users'), api.get('/roles')]);

    expect(users.path).toBe('/users');
    expect(roles.path).toBe('/roles');
    expect(state.refreshCalls).toBe(1);
  });

  it('un refresh posterior (otro vencimiento) vuelve a ejecutarse', async () => {
    const { state, handler } = fakeBackend();
    vi.stubGlobal('fetch', handler);

    await api.get('/users');
    state.accessValid = false;
    state.refreshTokenFresh = true;
    await api.get('/users');

    expect(state.refreshCalls).toBe(2);
  });

  it('si el refresh falla, la petición original termina en ApiError 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { error: { message: 'Sesión inválida' } }))
    );
    await expect(api.get('/users')).rejects.toMatchObject({ status: 401 });
  });

  it('expone message y details del formato { error: { message, details } } del backend', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(400, {
          error: {
            message: 'Datos inválidos',
            details: [{ field: 'bodyRaw', message: 'bodyRaw es obligatorio' }],
          },
        })
      )
    );
    const err = await api.post('/songs', {}).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.message).toBe('Datos inválidos');
    expect(err.details).toEqual([{ field: 'bodyRaw', message: 'bodyRaw es obligatorio' }]);
  });
});
