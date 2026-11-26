import { describe, it, expect, beforeEach } from 'vitest';
import { createApp, defineComponent, h } from 'vue';
import { useInstallPrompt } from '../../src/composables/useInstallPrompt.js';

/** Monta un componente mínimo para que corran onMounted/onUnmounted del composable. */
function mountComposable() {
  let api;
  const app = createApp(
    defineComponent({
      setup() {
        api = useInstallPrompt();
        return () => h('div');
      },
    })
  );
  app.mount(document.createElement('div'));
  return { api, unmount: () => app.unmount() };
}

/** Simula el evento que el navegador lanza cuando la PWA es instalable. */
function fireBeforeInstallPrompt() {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe('useInstallPrompt', () => {
  beforeEach(() => localStorage.clear());

  it('muestra el aviso al recibir beforeinstallprompt y evita el mini-infobar nativo', () => {
    const { api, unmount } = mountComposable();
    expect(api.installable.value).toBe(false);
    const event = fireBeforeInstallPrompt();
    expect(api.installable.value).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    unmount();
  });

  it('dismiss oculta el aviso y no vuelve a aparecer en la siguiente visita', () => {
    const first = mountComposable();
    fireBeforeInstallPrompt();
    first.api.dismiss();
    expect(first.api.installable.value).toBe(false);
    first.unmount();

    const second = mountComposable();
    fireBeforeInstallPrompt();
    expect(second.api.installable.value).toBe(false);
    second.unmount();
  });

  it('si localStorage falla, dismiss igual oculta el aviso en la sesión', () => {
    const { api, unmount } = mountComposable();
    fireBeforeInstallPrompt();
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('storage bloqueado');
    };
    try {
      expect(() => api.dismiss()).not.toThrow();
      expect(api.installable.value).toBe(false);
    } finally {
      Storage.prototype.setItem = original;
      unmount();
    }
  });
});
