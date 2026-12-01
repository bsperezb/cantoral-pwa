/**
 * Utilidades de las vistas de un repertorio (editor y presentación), que ahora también abren repertorios
 * de OTRAS personas desde un equipo (`?team=<id>` en la URL indica de dónde vienen).
 */

/**
 * Deja el repertorio `id` listo en el store. Los propios ya vienen en `load()`; uno ajeno (o uno que no está
 * en la lista, p. ej. un enlace directo) se pide al servidor, y si ya lo teníamos se vuelve a pedir para ver
 * lo último que guardó otra persona.
 */
export async function ensureRepertoire(store, id) {
  if (!store.loaded) await store.load();
  const have = store.getById(id);
  const foreign = have && have.access && have.access !== 'owner';
  if (!have || foreign) await store.fetchOne(id, { refresh: Boolean(have) });
  return store.getById(id);
}

/** A dónde vuelve el usuario: al equipo de origen si la URL trae `?team=`, si no a sus repertorios. */
export function backRoute(route) {
  const team = route.query.team;
  return team ? { name: 'team-detail', params: { id: team } } : { name: 'repertoires' };
}

/** Query que conserva el equipo de origen al saltar entre editor, presentación y canto. */
export const teamQuery = (route) => (route.query.team ? { team: route.query.team } : undefined);
