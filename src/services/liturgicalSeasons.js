/**
 * Tiempos litúrgicos (catálogo FIJO, en el orden del año litúrgico). Es la copia de cliente de
 * `cantoral-back/src/constants/liturgicalSeasons.js`: los slugs deben coincidir. Cada tiempo tiene dos
 * tokens de color en `assets/styles/_variables.css`: `--season-<slug>-dot` (el punto) y
 * `--season-<slug>-ink` (texto y borde, con contraste ≥ 4,5:1 en tema claro y oscuro).
 */
export const LITURGICAL_SEASONS = [
  { slug: 'adviento', name: 'Adviento', order: 1 },
  { slug: 'navidad', name: 'Navidad', order: 2 },
  { slug: 'ordinario', name: 'Tiempo Ordinario', order: 3 },
  { slug: 'cuaresma', name: 'Cuaresma', order: 4 },
  { slug: 'semana-santa', name: 'Semana Santa', order: 5 },
  { slug: 'pascua', name: 'Pascua', order: 6 },
];

/** El tiempo con ese slug, o null (también para null/undefined/desconocido). */
export const seasonBySlug = (slug) => LITURGICAL_SEASONS.find((s) => s.slug === slug) ?? null;

/** Nombres de las variables CSS de un tiempo. */
export const seasonVars = (slug) => ({
  dot: `var(--season-${slug}-dot)`,
  ink: `var(--season-${slug}-ink)`,
});
