import { describe, it, expect } from 'vitest';
import { filterSongs } from '../../src/services/songFilter.js';
import { normalize } from '../../src/services/text.js';

const songs = [
  { id: 'a', title: 'Canción de Entrada', artist: 'Coro Uno', categories: ['entrada'] },
  { id: 'b', title: 'Pan del cielo', artist: null, categories: ['comunion'] },
  { id: 'c', title: 'Pueblo de reyes', artist: 'Coro Dos', categories: ['entrada', 'comunion'] },
  { id: 'd', title: 'Sin categoría', artist: 'Nadie' }, // sin `categories`
];
const ids = (list) => list.map((s) => s.id);

describe('normalize', () => {
  it('quita acentos y mayúsculas y tolera null/undefined/números', () => {
    expect(normalize('CANCIÓN Ñandú')).toBe('cancion nandu');
    expect(normalize(null)).toBe('');
    expect(normalize(undefined)).toBe('');
    expect(normalize(42)).toBe('42');
  });
});

describe('filterSongs', () => {
  it('sin filtros devuelve todos', () => {
    expect(ids(filterSongs(songs))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('excluye los cantos que ya están en el momento', () => {
    expect(ids(filterSongs(songs, { excluded: new Set(['a', 'c']) }))).toEqual(['b', 'd']);
  });

  it('el texto ignora acentos y mayúsculas, en título y en artista', () => {
    expect(ids(filterSongs(songs, { query: 'cancion' }))).toEqual(['a']);
    expect(ids(filterSongs(songs, { query: 'CIELO' }))).toEqual(['b']);
    expect(ids(filterSongs(songs, { query: 'coro dos' }))).toEqual(['c']);
    expect(ids(filterSongs(songs, { query: '  coro  ' }))).toEqual(['a', 'c']); // recorta los extremos
    expect(ids(filterSongs(songs, { query: 'coro  dos' }))).toEqual([]); // el espacio interno sí cuenta
  });

  it('una categoría deja solo los cantos que la tienen', () => {
    expect(ids(filterSongs(songs, { categories: ['entrada'] }))).toEqual(['a', 'c']);
  });

  it('varias categorías son UNIÓN (cualquiera), no intersección', () => {
    expect(ids(filterSongs(songs, { categories: ['entrada', 'comunion'] }))).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('categorías y texto se combinan (ambos deben cumplirse)', () => {
    expect(ids(filterSongs(songs, { categories: ['comunion'], query: 'pueblo' }))).toEqual(['c']);
    expect(ids(filterSongs(songs, { categories: ['comunion'], query: 'cancion' }))).toEqual([]);
  });

  it('un canto sin categorías o sin artista no rompe el filtro', () => {
    expect(() => filterSongs(songs, { categories: ['x'], query: 'a' })).not.toThrow();
    expect(ids(filterSongs(songs, { categories: ['x'] }))).toEqual([]);
  });

  it('las exclusiones se aplican junto con categorías y texto', () => {
    const out = filterSongs(songs, {
      categories: ['entrada'],
      query: 'coro',
      excluded: new Set(['a']),
    });
    expect(ids(out)).toEqual(['c']);
  });
});
