import { normalize } from './text.js';

/**
 * Filtra cantos del catálogo para el buscador de un momento del repertorio.
 * - `excluded`: Set de ids que ya están en el momento.
 * - `query`: texto sobre título y artista, sin mayúsculas ni acentos.
 * - `categories`: slugs elegidos; un canto pasa si tiene AL MENOS UNA (unión). Vacío = todos.
 * @param {Array<{id:string,title?:string,artist?:string|null,categories?:string[]}>} songs
 * @param {{ query?: string, categories?: string[], excluded?: Set<string> }} [opts]
 */
export function filterSongs(songs, { query = '', categories = [], excluded = new Set() } = {}) {
  const q = normalize(query.trim());
  const wanted = new Set(categories);
  return songs.filter((s) => {
    if (excluded.has(s.id)) return false;
    if (wanted.size && !(s.categories ?? []).some((c) => wanted.has(c))) return false;
    return !q || normalize(s.title).includes(q) || normalize(s.artist).includes(q);
  });
}
