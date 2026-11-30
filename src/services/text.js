/** Texto en minúsculas y sin acentos: para comparar búsquedas ("cancion" encuentra "Canción"). */
export function normalize(str) {
  // NFD separa la letra de su acento; \p{M} son las marcas combinables (tildes, diéresis, ñ…).
  return (str ?? '').toString().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
