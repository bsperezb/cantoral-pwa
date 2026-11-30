import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { mountView } from './_mountView.js';
import SongPickerSheet from '../../src/components/molecules/SongPickerSheet.vue';

const SONGS = [
  { id: 'a', title: 'Canción de Entrada', artist: 'Coro Uno', categories: ['entrada'] },
  { id: 'b', title: 'Pan del cielo', artist: null, categories: ['comunion'] },
  { id: 'c', title: 'Pueblo de reyes', artist: 'Coro Dos', categories: ['entrada', 'comunion'] },
  { id: 'd', title: 'Sin categoría', artist: 'Nadie', categories: [] },
];
const CATEGORIES = [
  { slug: 'entrada', name: 'Entrada' },
  { slug: 'comunion', name: 'Comunión' },
  { slug: 'vacia', name: 'Vacía' }, // visible pero sin cantos: no debe ofrecerse
];

let mounted;
let open;
let events;

/** Anfitrión reactivo: permite cerrar y reabrir la hoja (el watch de `open` solo reacciona a cambios). */
function mount(props = {}) {
  open = ref(false);
  events = [];
  const Host = defineComponent({
    setup: () => () =>
      h(SongPickerSheet, {
        open: open.value,
        songs: SONGS,
        categories: CATEGORIES,
        excludedIds: [],
        onClose: () => events.push('close'),
        onSelect: (id) => events.push(`select:${id}`),
        ...props,
      }),
  });
  return mountView(Host).then(async (m) => {
    mounted = m;
    open.value = true;
    await nextTick();
    await nextTick();
  });
}

const body = () => document.body;
const titles = () => [...body().querySelectorAll('.picker__item-title')].map((t) => t.textContent);
const combo = () => body().querySelector('[role="combobox"]');
const optionNames = () =>
  [...body().querySelectorAll('[role="option"]')].map((o) => o.textContent.trim());
const chips = () =>
  [...body().querySelectorAll('.cms__chip')].map((c) => c.textContent.replace('×', '').trim());
const flush = async () => {
  await nextTick();
  await nextTick();
};

async function chooseCategory(name) {
  const opt = [...body().querySelectorAll('[role="option"]')].find(
    (o) => o.textContent.trim() === name
  );
  opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  await flush();
}
async function type(text) {
  const input = body().querySelector('.picker__input');
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flush();
}
const esc = () =>
  combo().dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  );

beforeEach(() => {
  document.body.innerHTML = '';
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

describe('SongPickerSheet', () => {
  it('sin filtros lista todos los cantos', async () => {
    await mount();
    expect(titles()).toEqual([
      'Canción de Entrada',
      'Pan del cielo',
      'Pueblo de reyes',
      'Sin categoría',
    ]);
  });

  it('solo ofrece categorías que tienen cantos (la visible pero vacía no aparece)', async () => {
    await mount();
    expect(optionNames()).toEqual(['Entrada', 'Comunión']);
  });

  it('sin categorías disponibles no muestra el campo y la búsqueda por texto sigue funcionando', async () => {
    await mount({ categories: [] });
    expect(combo()).toBeNull();
    await type('pan');
    expect(titles()).toEqual(['Pan del cielo']);
  });

  it('elegir una categoría filtra; elegir otra suma (unión); quitar un chip amplía', async () => {
    await mount();
    await chooseCategory('Entrada');
    expect(chips()).toEqual(['Entrada']);
    expect(titles()).toEqual(['Canción de Entrada', 'Pueblo de reyes']);

    await chooseCategory('Comunión');
    expect(chips()).toEqual(['Entrada', 'Comunión']);
    expect(titles()).toEqual(['Canción de Entrada', 'Pan del cielo', 'Pueblo de reyes']);

    body().querySelector('[aria-label="Quitar Entrada"]').click();
    await flush();
    expect(titles()).toEqual(['Pan del cielo', 'Pueblo de reyes']);
  });

  it('el texto ignora acentos y se combina con las categorías', async () => {
    await mount();
    await type('cancion');
    expect(titles()).toEqual(['Canción de Entrada']);

    await type('coro');
    await chooseCategory('Comunión');
    expect(titles()).toEqual(['Pueblo de reyes']); // Coro Uno (a) no es de Comunión
  });

  it('no ofrece los cantos que ya están en el momento', async () => {
    await mount({ excludedIds: ['a', 'd'] });
    expect(titles()).toEqual(['Pan del cielo', 'Pueblo de reyes']);
  });

  it('anuncia el número de resultados a los lectores de pantalla', async () => {
    await mount();
    expect(body().querySelector('[role="status"]').textContent.trim()).toBe('4 cantos');
    await chooseCategory('Entrada');
    await type('canci');
    expect(body().querySelector('[role="status"]').textContent.trim()).toBe('1 canto');
  });

  it('sin coincidencias muestra el mensaje y "Quitar filtros" restablece la lista', async () => {
    await mount();
    await chooseCategory('Comunión');
    await type('canci'); // "Canción de Entrada" no es de Comunión
    expect(titles()).toEqual([]);
    expect(body().textContent).toContain('Ningún canto coincide con el filtro');

    [...body().querySelectorAll('button')]
      .find((b) => b.textContent.includes('Quitar filtros'))
      .click();
    await flush();
    expect(chips()).toEqual([]);
    expect(titles()).toHaveLength(4);
  });

  it('si no hay cantos que añadir (sin filtros) lo dice y no ofrece quitar filtros', async () => {
    await mount({ songs: [] });
    expect(body().textContent).toContain('No hay cantos para añadir');
    expect(
      [...body().querySelectorAll('button')].some((b) => b.textContent.includes('Quitar filtros'))
    ).toBe(false);
  });

  it('al reabrir la hoja el texto y las categorías vuelven a estar vacíos', async () => {
    await mount();
    await chooseCategory('Entrada');
    await type('canci');
    open.value = false;
    await flush();
    open.value = true;
    await flush();

    expect(body().querySelector('.picker__input').value).toBe('');
    expect(chips()).toEqual([]);
    expect(titles()).toHaveLength(4);
  });

  it('pulsar un canto emite select con su id', async () => {
    await mount();
    [...body().querySelectorAll('.picker__item')][1].click();
    expect(events).toEqual(['select:b']);
  });

  it('Escape con la lista de categorías visible solo la cierra; el segundo Escape cierra la hoja', async () => {
    await mount();
    combo().focus(); // abre la lista de sugerencias
    await flush();
    expect(body().querySelector('.cms__list').style.display).not.toBe('none');

    esc();
    await flush();
    expect(events).toEqual([]); // la hoja sigue abierta
    expect(body().querySelector('.cms__list').style.display).toBe('none');

    esc();
    await flush();
    expect(events).toEqual(['close']);
  });
});
