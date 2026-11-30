import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { mountView } from './_mountView.js';

const idb = vi.hoisted(() => ({ store: new Map() }));
vi.mock('../../src/services/apiClient.js', () => ({
  ApiError: class ApiError extends Error {},
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));
vi.mock('../../src/services/songRepository.js', () => ({
  createSongRepository: () => ({
    downloadedIds: async () => new Set(),
    get: vi.fn(),
    remove: vi.fn(),
  }),
}));
vi.mock('../../src/composables/useIndexedDB.js', () => ({
  STORES: { preferences: 'preferences' },
  useIndexedDB: () => ({
    put: vi.fn(async (_s, v, k) => idb.store.set(k, v)),
    get: vi.fn(async (_s, k) => idb.store.get(k) ?? null),
  }),
}));

const { api } = await import('../../src/services/apiClient.js');
const CategoriesView = (await import('../../src/views/CategoriesView.vue')).default;
const CategorySongsView = (await import('../../src/views/CategorySongsView.vue')).default;
const HomeView = (await import('../../src/views/HomeView.vue')).default;

const VISIBLE = [
  { id: 1, name: 'Entrada', slug: 'entrada', isVisible: true, songCount: 2 },
  { id: 2, name: 'Comunión', slug: 'comunion', isVisible: true, songCount: 1 },
];
const ALL = [
  ...VISIBLE,
  { id: 3, name: 'Cuaresma', slug: 'cuaresma', isVisible: false, songCount: 0 },
];
const SONGS = [
  {
    id: 1,
    slug: 'a',
    title: 'Canto A',
    artistName: null,
    categories: [{ name: 'Entrada', slug: 'entrada' }],
  },
  {
    id: 2,
    slug: 'b',
    title: 'Canto B',
    artistName: null,
    categories: [{ name: 'Entrada', slug: 'entrada' }],
  },
  {
    id: 3,
    slug: 'c',
    title: 'Canto C',
    artistName: null,
    categories: [{ name: 'Comunión', slug: 'comunion' }],
  },
];

/** Simula el backend: sesión (permisos) + categorías por alcance + catálogo de cantos. */
function backend(permissions) {
  api.get.mockImplementation(async (path) => {
    if (path === '/auth/me') {
      if (!permissions) throw new Error('401');
      return { user: { id: 1, name: 'U' }, roles: [], permissions };
    }
    if (path === '/categories') return { categories: VISIBLE };
    if (path === '/categories?scope=all') return { categories: ALL };
    if (path.startsWith('/songs')) return { songs: SONGS, pages: 1 };
    throw new Error(`ruta no simulada: ${path}`);
  });
}
const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 0));
    await nextTick();
  }
};

let mounted;
beforeEach(() => {
  vi.clearAllMocks();
  idb.store.clear();
  document.body.innerHTML = '';
});
afterEach(() => mounted?.unmount());

describe('Categorías — vista según permiso', () => {
  it('usuario SIN permiso: tarjetas solo de las visibles, sin controles de administración', async () => {
    backend(['songs:read']);
    mounted = await mountView(CategoriesView, { path: '/categorias' });
    await settle();

    const cards = [...mounted.el.querySelectorAll('.cards__card')];
    expect(cards.map((c) => c.querySelector('.cards__name').textContent.trim())).toEqual([
      'Entrada',
      'Comunión',
    ]);
    expect(mounted.el.textContent).not.toContain('Cuaresma');
    expect(mounted.el.querySelector('.admin')).toBeNull();
    expect(mounted.el.querySelector('input[type="checkbox"]')).toBeNull();
    expect(api.get).toHaveBeenCalledWith('/categories');
    expect(api.get).not.toHaveBeenCalledWith('/categories?scope=all');
  });

  it('anónimo: también ve las tarjetas (2 columnas en móvil)', async () => {
    backend(null);
    mounted = await mountView(CategoriesView, { path: '/categorias' });
    await settle();
    expect(mounted.el.querySelectorAll('.cards__card')).toHaveLength(2);
    // Cada tarjeta lleva a la página de cantos de su categoría.
    expect(mounted.el.querySelector('.cards__card').getAttribute('href')).toBe(
      '/categorias/entrada'
    );
  });

  it('con categories:manage: vista de gestión con TODAS (ocultas incluidas) y su interruptor', async () => {
    backend(['categories:manage']);
    mounted = await mountView(CategoriesView, { path: '/categorias' });
    await settle();

    expect(mounted.el.querySelector('.cards__card')).toBeNull();
    const names = [...mounted.el.querySelectorAll('.admin__name')].map((e) => e.textContent.trim());
    expect(names).toEqual(['Entrada', 'Comunión', 'Cuaresma']);
    const toggles = [...mounted.el.querySelectorAll('input[type="checkbox"]')];
    expect(toggles.map((t) => t.checked)).toEqual([true, true, false]);
    expect(mounted.el.textContent).toContain('Oculta');
    expect(mounted.el.querySelector('button[aria-label="Renombrar Entrada"]')).not.toBeNull();
    expect(mounted.el.querySelector('button[aria-label="Eliminar Entrada"]')).not.toBeNull();
    expect(api.get).toHaveBeenCalledWith('/categories?scope=all');
  });

  it('el interruptor publica una categoría oculta (PATCH isVisible)', async () => {
    backend(['categories:manage']);
    mounted = await mountView(CategoriesView, { path: '/categorias' });
    await settle();

    const hiddenToggle = [...mounted.el.querySelectorAll('input[type="checkbox"]')][2];
    hiddenToggle.checked = true;
    hiddenToggle.dispatchEvent(new Event('change'));
    await settle();
    expect(api.patch).toHaveBeenCalledWith('/categories/3', { isVisible: true });
  });

  it('sin categorías visibles: mensaje vacío', async () => {
    api.get.mockImplementation(async (path) => {
      if (path === '/auth/me') throw new Error('401');
      if (path === '/categories') return { categories: [] };
      return { songs: [], pages: 1 };
    });
    mounted = await mountView(CategoriesView, { path: '/categorias' });
    await settle();
    expect(mounted.el.textContent).toContain('Aún no hay categorías disponibles');
  });
});

describe('Cantos de una categoría', () => {
  it('lista los cantos de la categoría con enlace que recuerda de dónde vienes (?cat=)', async () => {
    backend(null);
    mounted = await mountView(CategorySongsView, {
      path: '/categorias/entrada',
      props: { slug: 'entrada' },
    });
    await settle();

    expect(mounted.el.querySelector('h2').textContent).toBe('Entrada');
    const titles = [...mounted.el.querySelectorAll('.song-list__title')].map((e) =>
      e.textContent.trim()
    );
    expect(titles).toEqual(['Canto A', 'Canto B']);
    expect(mounted.el.querySelector('.song-list__link').getAttribute('href')).toBe(
      '/canto/a?cat=entrada'
    );
  });

  it('una categoría oculta (o inexistente) no está disponible para un usuario común', async () => {
    backend(['songs:read']);
    mounted = await mountView(CategorySongsView, {
      path: '/categorias/cuaresma',
      props: { slug: 'cuaresma' },
    });
    await settle();
    expect(mounted.el.textContent).toContain('Esta categoría no está disponible');
    expect(mounted.el.querySelector('.song-list__title')).toBeNull();
  });

  it('un gestor sí puede abrir una categoría oculta', async () => {
    backend(['categories:manage']);
    mounted = await mountView(CategorySongsView, {
      path: '/categorias/cuaresma',
      props: { slug: 'cuaresma' },
    });
    await settle();
    expect(mounted.el.querySelector('h2').textContent).toBe('Cuaresma');
  });
});

describe('Home', () => {
  it('no muestra chips de filtro por categoría ni pide categorías', async () => {
    backend(null);
    mounted = await mountView(HomeView, { path: '/' });
    await settle();

    expect(mounted.el.querySelector('[aria-label="Filtrar por categoría"]')).toBeNull();
    expect(mounted.el.querySelector('.category-filter')).toBeNull();
    expect(mounted.el.querySelector('[aria-pressed]')).toBeNull(); // los chips eran botones aria-pressed
    expect(
      mounted.el.querySelector('input[type="search"], [role="searchbox"], input')
    ).not.toBeNull(); // buscador presente
    expect(api.get).not.toHaveBeenCalledWith('/categories');
    expect(mounted.el.querySelectorAll('.song-list__title')).toHaveLength(3);
  });
});
