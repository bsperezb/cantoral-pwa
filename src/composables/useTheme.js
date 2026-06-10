import { watch } from 'vue';
import { usePreferencesStore } from '../stores/preferences.store.js';

export const THEMES = ['light', 'dark', 'auto'];

const THEME_COLORS = { light: '#ffffff', dark: '#111827' };

function prefersDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

/** ¿El tema elegido se ve oscuro ahora mismo? (resuelve 'auto' contra el sistema). */
function resolvesDark(theme) {
  return theme === 'dark' || (theme === 'auto' && prefersDark());
}

/**
 * Aplica el tema al <html> (data-theme), espeja a localStorage (anti-FOUC en el
 * próximo arranque) y sincroniza el meta theme-color de la barra del navegador.
 */
function applyTheme(theme) {
  const t = THEMES.includes(theme) ? theme : 'light';
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem('cantoral-theme', t);
  } catch {
    /* localStorage no disponible: el tema sigue aplicado en el DOM */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolvesDark(t) ? THEME_COLORS.dark : THEME_COLORS.light);
}

/**
 * Conecta la preferencia de tema con el DOM. Llamar una vez en el shell (App.vue).
 * Expone `toggle()` para el botón claro/oscuro de la cabecera.
 */
export function useTheme() {
  const prefs = usePreferencesStore();

  watch(() => prefs.theme, applyTheme, { immediate: true });

  function toggle() {
    prefs.theme = resolvesDark(document.documentElement.dataset.theme) ? 'light' : 'dark';
  }

  return { toggle, applyTheme, THEMES };
}
