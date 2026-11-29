import { describe, it, expect, vi, beforeEach } from 'vitest';

const { push, logout } = vi.hoisted(() => ({ push: vi.fn(async () => {}), logout: vi.fn(async () => {}) }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('../../src/stores/auth.store.js', () => ({ useAuthStore: () => ({ logout }) }));

const { useLogout } = await import('../../src/composables/useLogout.js');

describe('useLogout', () => {
  beforeEach(() => vi.clearAllMocks());

  it('cierra la sesión y después navega al Home', async () => {
    const order = [];
    logout.mockImplementationOnce(async () => order.push('logout'));
    push.mockImplementationOnce(async () => order.push('push'));
    await useLogout()();
    expect(order).toEqual(['logout', 'push']);
    expect(push).toHaveBeenCalledWith({ name: 'home' });
  });

  it('navega al Home aunque la sesión ya estuviera cerrada (siempre)', async () => {
    await useLogout()();
    await useLogout()();
    expect(push).toHaveBeenCalledTimes(2);
  });
});
