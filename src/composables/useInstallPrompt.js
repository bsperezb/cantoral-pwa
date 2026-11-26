import { onMounted, onUnmounted, ref } from 'vue';

const DISMISSED_KEY = 'cantoral-install-dismissed';

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Composable que captura el evento `beforeinstallprompt` y expone una API simple.
 */
export function useInstallPrompt() {
  const installable = ref(false);
  let deferredEvent = null;

  function onBeforeInstall(e) {
    e.preventDefault();
    deferredEvent = e;
    installable.value = !wasDismissed();
  }

  /** El usuario descarta el aviso: se oculta y no vuelve a molestar en próximas visitas. */
  function dismiss() {
    installable.value = false;
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      /* sin almacenamiento: queda oculto solo durante esta sesión */
    }
  }

  function onInstalled() {
    installable.value = false;
    deferredEvent = null;
  }

  async function promptInstall() {
    if (!deferredEvent) return null;
    deferredEvent.prompt();
    const choice = await deferredEvent.userChoice;
    deferredEvent = null;
    installable.value = false;
    return choice?.outcome ?? null;
  }

  onMounted(() => {
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
  });
  onUnmounted(() => {
    window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    window.removeEventListener('appinstalled', onInstalled);
  });

  return { installable, promptInstall, dismiss };
}
