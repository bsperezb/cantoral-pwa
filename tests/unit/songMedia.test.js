import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import { mountView } from './_mountView.js';

const idb = vi.hoisted(() => ({ store: new Map() }));
vi.mock('../../src/services/apiClient.js', () => ({
  ApiError: class ApiError extends Error {},
  apiUrl: (p) => `http://api.test${p}`,
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn(), upload: vi.fn() },
}));
vi.mock('../../src/services/songRepository.js', () => ({
  createSongRepository: () => ({
    downloadedIds: async () => new Set(),
    remove: vi.fn(),
    get: vi.fn(),
    // Devuelve un registro con el mismo shape que el real (parsed + extra).
    save: vi.fn(async (id, raw, meta = {}) => ({
      id,
      parsed: { id, metadata: { ...meta.metadata }, sections: [], sourceFormat: 'native' },
      extra: meta.extra ?? null,
    })),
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
const SongEditorView = (await import('../../src/views/SongEditorView.vue')).default;
const SongDetailView = (await import('../../src/views/SongDetailView.vue')).default;

const ID = 'GGaEEvzGUEg';
const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 0));
    await nextTick();
  }
};
const routes = [
  { path: '/canto/:id/editar', name: 'song-edit', component: { template: '<div />' } },
];

const SONG = {
  id: 7,
  slug: 'mi-canto',
  title: 'Mi canto',
  artistName: 'Ana',
  songKey: 'G',
  status: 'published',
  sourceFormat: 'native',
  bodyRaw: '---\ntitle: Mi canto\nkey: G\n---\n\n[Verso]\nG\nletra\n',
  categories: [],
  youtubeId: null,
  audio: null,
  createdByName: 'Ana',
};

function backend({ permissions = ['songs:create', 'songs:edit'], song = SONG } = {}) {
  api.get.mockImplementation(async (path) => {
    if (path === '/auth/me') return { user: { id: 1, name: 'U' }, roles: [], permissions };
    if (path.startsWith('/categories')) return { categories: [] };
    if (path.startsWith('/songs?')) return { songs: [song], pages: 1 };
    if (/^\/songs\/[^/]+$/.test(path)) return { song };
    if (path.endsWith('/history')) return { edits: [] };
    throw new Error(`no simulado: ${path}`);
  });
  api.post.mockResolvedValue({ song: { ...song, id: 7, slug: 'nuevo-canto' } });
  api.put.mockResolvedValue({ song });
  api.upload.mockResolvedValue({ song });
  api.del.mockResolvedValue({ song });
}
const pick = (el, which, file) => {
  const inputs = el.querySelectorAll('input[type="file"]');
  const input = which === 'capture' ? inputs[0] : inputs[1];
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
};
const setValue = (el, selector, value) => {
  const input = el.querySelector(selector);
  input.value = value;
  input.dispatchEvent(new Event('input'));
};
const saveBtn = (el) =>
  [...el.querySelectorAll('.editor__actions button')].find((b) =>
    /Crear canto|Guardar cambios/.test(b.textContent)
  );
const fill = async (el) => {
  setValue(el, '#song-title', 'Nuevo canto');
  el.querySelector('[role="radiogroup"][aria-label="Nota"] button').click(); // Do
  setValue(el, '.editor__textarea', '[Verso]\nC\nletra');
  await settle();
};

let mounted;
beforeEach(() => {
  vi.clearAllMocks();
  // jsdom no implementa las URLs de objeto (los navegadores sí).
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  idb.store.clear();
  document.body.innerHTML = '';
});
afterEach(() => mounted?.unmount());

describe('Editor — enlace de YouTube', () => {
  it('un enlace inválido bloquea Guardar y muestra el aviso; uno válido lo permite', async () => {
    backend();
    mounted = await mountView(SongEditorView, { path: '/canto/nuevo', routes });
    await settle();
    await fill(mounted.el);
    expect(saveBtn(mounted.el).disabled).toBe(false);

    setValue(mounted.el, '#song-youtube', 'https://evil.com/x');
    await settle();
    expect(saveBtn(mounted.el).disabled).toBe(true);
    expect(mounted.el.querySelector('#song-youtube-err')).not.toBeNull();

    setValue(mounted.el, '#song-youtube', `https://youtu.be/${ID}`);
    await settle();
    expect(saveBtn(mounted.el).disabled).toBe(false);
    expect(mounted.el.querySelector('#song-youtube-err')).toBeNull();
  });

  it('al guardar envía youtubeUrl (y vacío para quitarlo)', async () => {
    backend({ song: { ...SONG, youtubeId: ID } });
    mounted = await mountView(SongEditorView, {
      path: '/canto/mi-canto/editar',
      props: { id: 'mi-canto' },
      routes,
    });
    await settle();
    expect(mounted.el.querySelector('#song-youtube').value).toBe(
      `https://www.youtube.com/watch?v=${ID}`
    );

    setValue(mounted.el, '#song-youtube', '');
    await settle();
    saveBtn(mounted.el).click();
    await settle();
    expect(api.put.mock.calls[0][1].youtubeUrl).toBe('');
  });
});

describe('Editor — audio', () => {
  it('canto nuevo con audio: primero crea el canto y luego sube el archivo a SU id', async () => {
    backend();
    mounted = await mountView(SongEditorView, { path: '/canto/nuevo', routes });
    await settle();
    await fill(mounted.el);

    const file = new File([new Uint8Array(1000)], 'voz.m4a', { type: 'audio/mp4' });
    pick(mounted.el, 'capture', file);
    await settle();
    expect(mounted.el.textContent).toContain('se sube al guardar');

    saveBtn(mounted.el).click();
    await settle();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.upload).toHaveBeenCalledWith('/songs/7/audio', file);
    // POST antes que upload.
    expect(api.post.mock.invocationCallOrder[0]).toBeLessThan(
      api.upload.mock.invocationCallOrder[0]
    );
  });

  it('un archivo de más de 6 MB se rechaza en el cliente y no se sube', async () => {
    backend();
    mounted = await mountView(SongEditorView, { path: '/canto/nuevo', routes });
    await settle();
    const big = new File([new Uint8Array(7 * 1024 * 1024)], 'enorme.wav', { type: 'audio/wav' });
    pick(mounted.el, 'file', big);
    await settle();
    expect(mounted.el.textContent).toContain('supera los 6 MB');
    expect(mounted.el.querySelector('.media__audio')).toBeNull();
  });

  it('si el audio falla tras crear el canto, abre su edición con el aviso (sin duplicar el canto)', async () => {
    backend();
    api.upload.mockRejectedValue(new Error('No se pudo procesar el audio'));
    mounted = await mountView(SongEditorView, { path: '/canto/nuevo', routes });
    await settle();
    await fill(mounted.el);
    pick(mounted.el, 'file', new File([new Uint8Array(500)], 'a.wav', { type: 'audio/wav' }));
    await settle();

    saveBtn(mounted.el).click();
    await settle();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(mounted.router.currentRoute.value.name).toBe('song-edit');
    expect(mounted.router.currentRoute.value.params.id).toBe('nuevo-canto');
    expect(mounted.router.currentRoute.value.query.audioError).toBe('No se pudo procesar el audio');
  });

  it('editar con audio guardado: se puede quitar y al guardar llama a DELETE', async () => {
    const song = { ...SONG, audio: { url: '/songs/7/audio?v=abc', bytes: 40000, seconds: 95 } };
    backend({ song });
    mounted = await mountView(SongEditorView, {
      path: '/canto/mi-canto/editar',
      props: { id: 'mi-canto' },
      routes,
    });
    await settle();
    expect(mounted.el.querySelector('audio').getAttribute('src')).toBe(
      'http://api.test/songs/7/audio?v=abc'
    );
    expect(mounted.el.textContent).toContain('1:35');

    [...mounted.el.querySelectorAll('.media button')]
      .find((b) => /Quitar audio/.test(b.textContent))
      .click();
    await settle();
    expect(mounted.el.textContent).toContain('El audio se quitará al guardar');

    saveBtn(mounted.el).click();
    await settle();
    expect(api.del).toHaveBeenCalledWith('/songs/7/audio');
    expect(api.upload).not.toHaveBeenCalled();
  });

  it('sin audio elegido no se llama a upload ni a DELETE', async () => {
    backend();
    mounted = await mountView(SongEditorView, {
      path: '/canto/mi-canto/editar',
      props: { id: 'mi-canto' },
      routes,
    });
    await settle();
    saveBtn(mounted.el).click();
    await settle();
    expect(api.upload).not.toHaveBeenCalled();
    expect(api.del).not.toHaveBeenCalled();
  });
});

describe('Detalle — barra de referencia', () => {
  it('muestra el botón de YouTube (seguro) y el reproductor arriba del canto', async () => {
    backend({
      song: {
        ...SONG,
        youtubeId: ID,
        audio: { url: '/songs/7/audio?v=abc', bytes: 1, seconds: 5 },
      },
    });
    mounted = await mountView(SongDetailView, {
      path: '/canto/mi-canto',
      props: { id: 'mi-canto' },
    });
    await settle();

    const link = mounted.el.querySelector('.song-detail__yt');
    expect(link.getAttribute('href')).toBe(`https://www.youtube.com/watch?v=${ID}`);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    const audio = mounted.el.querySelector('.song-detail__audio');
    expect(audio.getAttribute('src')).toBe('http://api.test/songs/7/audio?v=abc');
    expect(audio.getAttribute('preload')).toBe('none');
    // La barra va ANTES del contenido del canto.
    const bar = mounted.el.querySelector('.song-detail__reference');
    const toolbar = mounted.el.querySelector('.song-detail__toolbar');
    expect(bar.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sin enlace ni audio no se renderiza la barra', async () => {
    backend();
    mounted = await mountView(SongDetailView, {
      path: '/canto/mi-canto',
      props: { id: 'mi-canto' },
    });
    await settle();
    expect(mounted.el.querySelector('.song-detail__reference')).toBeNull();
  });

  it('solo YouTube: sin reproductor; solo audio: sin botón', async () => {
    backend({ song: { ...SONG, youtubeId: ID } });
    mounted = await mountView(SongDetailView, {
      path: '/canto/mi-canto',
      props: { id: 'mi-canto' },
    });
    await settle();
    expect(mounted.el.querySelector('.song-detail__yt')).not.toBeNull();
    expect(mounted.el.querySelector('audio')).toBeNull();
    mounted.unmount();

    backend({ song: { ...SONG, audio: { url: '/songs/7/audio?v=z', bytes: 1, seconds: 2 } } });
    mounted = await mountView(SongDetailView, {
      path: '/canto/mi-canto',
      props: { id: 'mi-canto' },
    });
    await settle();
    expect(mounted.el.querySelector('.song-detail__yt')).toBeNull();
    expect(mounted.el.querySelector('audio')).not.toBeNull();
  });
});
