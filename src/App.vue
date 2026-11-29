<script setup>
import { RouterView, RouterLink } from 'vue-router';
import { onMounted, ref, computed } from 'vue';
import { useOfflineManager } from './composables/useOfflineManager.js';
import { useInstallPrompt } from './composables/useInstallPrompt.js';
import { useTheme } from './composables/useTheme.js';
import { usePreferencesStore } from './stores/preferences.store.js';
import { useAuthStore } from './stores/auth.store.js';
import { useLogout } from './composables/useLogout.js';
import BaseIcon from './components/atoms/BaseIcon.vue';
import AppDrawer from './components/molecules/AppDrawer.vue';
import LoginModal from './components/organisms/LoginModal.vue';

const { initAutoDownloadOnInstall } = useOfflineManager();
const { installable, promptInstall, dismiss: dismissInstall } = useInstallPrompt();
const prefs = usePreferencesStore();
const auth = useAuthStore();
const logout = useLogout();
const { toggle: toggleTheme } = useTheme();

const drawerOpen = ref(false);
const loginOpen = ref(false);

const themeIsDark = computed(() => {
  const t = prefs.theme;
  return (
    t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  );
});

// Cerrar sesión siempre lleva al Home (también cierra el drawer en móvil).
async function logoutAndClose() {
  await logout();
  closeDrawer();
}

function closeDrawer() {
  drawerOpen.value = false;
}

onMounted(() => {
  if (!prefs.loaded) prefs.load();
  auth.ensureLoaded();
  initAutoDownloadOnInstall();
});
</script>

<template>
  <div class="app-shell" :class="{ 'app-shell--drawer-open': drawerOpen }">
    <a href="#main-content" class="skip-link">Saltar al contenido</a>

    <header class="app-shell__header">
      <button
        type="button"
        class="app-shell__hamburger"
        :aria-expanded="drawerOpen"
        aria-label="Abrir menú"
        @click="drawerOpen = !drawerOpen"
      >
        <BaseIcon name="menu" :size="24" />
      </button>

      <RouterLink :to="{ name: 'home' }" class="app-shell__brand" @click="closeDrawer">
        <BaseIcon name="music" :size="22" />
        <span>Cantoral</span>
      </RouterLink>

      <div class="app-shell__actions">
        <button
          type="button"
          class="app-shell__icon-btn"
          :aria-label="themeIsDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
          @click="toggleTheme"
        >
          <BaseIcon :name="themeIsDark ? 'sun' : 'moon'" :size="20" />
        </button>

        <template v-if="auth.isAuthenticated">
          <span class="app-shell__user" :title="auth.displayName">
            <BaseIcon name="user" :size="18" />
            <span class="app-shell__user-name">{{ auth.displayName }}</span>
          </span>
          <button
            type="button"
            class="app-shell__icon-btn"
            aria-label="Cerrar sesión"
            @click="logoutAndClose"
          >
            <BaseIcon name="log-out" :size="20" />
          </button>
        </template>
        <button v-else type="button" class="app-shell__login" @click="loginOpen = true">
          <BaseIcon name="log-in" :size="18" />
          <span>Entrar</span>
        </button>
      </div>
    </header>

    <AppDrawer class="app-shell__drawer" @navigate="closeDrawer" />
    <div class="app-shell__overlay" @click="closeDrawer" />

    <main id="main-content" class="app-shell__main">
      <RouterView v-slot="{ Component }">
        <Suspense v-if="Component">
          <component :is="Component" />
          <template #fallback>
            <p class="app-shell__loading">Cargando…</p>
          </template>
        </Suspense>
      </RouterView>
    </main>

    <div v-if="installable" class="app-shell__install" role="dialog">
      <p>Instala Cantoral en tu dispositivo para acceso offline completo.</p>
      <button type="button" @click="promptInstall">Instalar</button>
      <button
        type="button"
        class="app-shell__install-close"
        aria-label="Cerrar aviso de instalación"
        @click="dismissInstall"
      >
        <BaseIcon name="close" :size="20" />
      </button>
    </div>

    <LoginModal v-if="loginOpen" @close="loginOpen = false" @success="loginOpen = false" />
  </div>
</template>

<style scoped>
.app-shell {
  --header-height: 56px;
  --sidebar-width: 260px;
  min-height: 100dvh;
  display: grid;
  grid-template-rows: var(--header-height) 1fr;
  grid-template-columns: minmax(0, 1fr);
}
.skip-link {
  position: absolute;
  top: -40px;
  left: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  border-radius: var(--radius-md);
  z-index: 100;
  transition: top var(--transition-fast);
}
.skip-link:focus {
  top: var(--space-2);
}

/* ---------- Header ---------- */
.app-shell__header {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0 var(--space-3);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  position: sticky;
  top: 0;
  z-index: 30;
  backdrop-filter: blur(6px);
}
.app-shell__hamburger,
.app-shell__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  border-radius: var(--radius-md);
  color: var(--color-text);
  transition: background var(--transition-fast);
}
.app-shell__hamburger:hover,
.app-shell__icon-btn:hover {
  background: var(--color-surface-2);
}
.app-shell__brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-weight: 700;
  color: var(--color-primary);
  font-size: var(--font-size-lg);
  text-decoration: none;
}
.app-shell__actions {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}
.app-shell__user {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  max-width: 40vw;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: 500;
}
.app-shell__user-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-shell__login {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  min-height: 40px;
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  font-weight: 600;
  font-size: var(--font-size-sm);
}
.app-shell__login:hover {
  background: var(--color-primary-hover);
}

/* ---------- Drawer (mobile: overlay; desktop: sidebar) ---------- */
.app-shell__drawer {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  width: min(82vw, var(--sidebar-width));
  background: var(--color-surface);
  border-right: 1px solid var(--color-border);
  z-index: 45;
  transform: translateX(-100%);
  transition: transform var(--transition-base);
  overflow-y: auto;
  padding-top: var(--space-3);
}
.app-shell--drawer-open .app-shell__drawer {
  transform: translateX(0);
  box-shadow: var(--shadow-lg);
}
.app-shell__overlay {
  position: fixed;
  inset: 0;
  background: rgb(0 0 0 / 0.4);
  z-index: 40;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--transition-base);
}
.app-shell--drawer-open .app-shell__overlay {
  opacity: 1;
  pointer-events: auto;
}

/* ---------- Main ---------- */
.app-shell__main {
  padding: var(--space-4);
  max-width: var(--content-max-width);
  width: 100%;
  margin-inline: auto;
}
.app-shell__loading {
  padding: var(--space-6);
  text-align: center;
  color: var(--color-text-muted);
}

/* ---------- Desktop: persistent sidebar ---------- */
@media (min-width: 900px) {
  .app-shell {
    --header-height: 64px;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  }
  .app-shell__hamburger {
    display: none;
  }
  .app-shell__drawer {
    position: sticky;
    top: var(--header-height);
    height: calc(100dvh - var(--header-height));
    transform: none;
    box-shadow: none;
    z-index: 1;
    grid-column: 1;
    grid-row: 2;
  }
  .app-shell__overlay {
    display: none;
  }
  .app-shell__main {
    grid-column: 2;
    grid-row: 2;
    padding: var(--space-5);
  }
}

/* ---------- Install prompt ---------- */
.app-shell__install {
  position: fixed;
  bottom: var(--space-4);
  left: var(--space-4);
  right: var(--space-4);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  max-width: var(--content-max-width);
  margin-inline: auto;
  z-index: 50;
}
.app-shell__install button {
  background: white;
  color: var(--color-primary);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  font-weight: 600;
  min-height: 44px;
}
.app-shell__install .app-shell__install-close {
  background: transparent;
  color: inherit;
  min-width: 44px;
  padding: 0;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
</style>
