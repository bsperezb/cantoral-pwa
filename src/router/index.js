import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth.store.js';

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
  },
  {
    // Estática antes que dinámica; vue-router prioriza segmentos fijos igualmente.
    path: '/canto/nuevo',
    name: 'song-new',
    component: () => import('../views/SongEditorView.vue'),
    meta: { requiresPermission: 'songs:create' },
  },
  {
    path: '/canto/:id/editar',
    name: 'song-edit',
    component: () => import('../views/SongEditorView.vue'),
    props: true,
    meta: { requiresPermission: 'songs:edit' },
  },
  {
    path: '/canto/:id',
    name: 'song-detail',
    component: () => import('../views/SongDetailView.vue'),
    props: true,
  },
  {
    path: '/categorias',
    name: 'categories',
    component: () => import('../views/CategoriesView.vue'),
  },
  {
    path: '/categorias/:slug',
    name: 'category-songs',
    component: () => import('../views/CategorySongsView.vue'),
    props: true,
  },
  {
    path: '/offline',
    name: 'offline-manager',
    component: () => import('../views/OfflineManagerView.vue'),
  },
  {
    path: '/usuarios',
    name: 'users-admin',
    component: () => import('../views/UsersAdminView.vue'),
    meta: { requiresPermission: 'users:manage' },
  },
  {
    path: '/ajustes',
    name: 'settings',
    component: () => import('../views/SettingsView.vue'),
  },
  {
    path: '/repertorios',
    name: 'repertoires',
    component: () => import('../views/RepertoiresListView.vue'),
  },
  {
    path: '/repertorios/:id/editar',
    name: 'repertoire-edit',
    component: () => import('../views/RepertoireEditorView.vue'),
    props: true,
  },
  {
    path: '/repertorios/:id/presentar',
    name: 'repertoire-present',
    component: () => import('../views/RepertoirePresentView.vue'),
    props: true,
  },
  {
    path: '/equipos',
    name: 'teams',
    component: () => import('../views/TeamsListView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/equipos/:id',
    name: 'team-detail',
    component: () => import('../views/TeamDetailView.vue'),
    props: true,
    meta: { requiresAuth: true },
  },
];

/**
 * Scroll al navegar: atrás/adelante vuelve a donde estabas; una pantalla nueva empieza arriba; un cambio solo
 * de query en la misma ruta (p. ej. `?moment=` al pasar de momento en la presentación) no mueve la página.
 * Sin esto el router no gestiona el scroll y una pantalla nueva podía abrirse a media altura.
 */
export function scrollBehavior(to, from, saved) {
  if (saved) return saved;
  if (to.path === from.path) return false;
  return { top: 0 };
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior,
});

// Guard de acceso: bloquea rutas que declaran `requiresPermission` (RBAC) o `requiresAuth` (solo sesión).
// Las rutas públicas renderizan al instante (la sesión se resuelve en segundo
// plano vía App.vue). El backend revalida siempre cada acción protegida.
router.beforeEach(async (to) => {
  const { requiresPermission, requiresAuth } = to.meta ?? {};
  if (!requiresPermission && !requiresAuth) return true;
  const auth = useAuthStore();
  await auth.ensureLoaded(); // resuelve la sesión una sola vez (compartida con App.vue)
  if (requiresAuth && !auth.isAuthenticated) return { name: 'home' };
  if (requiresPermission && !auth.can(requiresPermission)) return { name: 'home' };
  return true;
});
