/**
 * ¿Puede esta persona gestionar el audio/enlace de ESTE canto? Misma regla que `assertCanManageMedia`
 * del servidor: `songs:edit`, o `songs:create` sobre un canto creado por ella. Solo decide si se
 * muestra el botón; el servidor revalida siempre.
 */
export function canManageSongMedia(auth, createdById) {
  if (auth.can('songs:edit')) return true;
  return (
    auth.can('songs:create') && createdById != null && String(createdById) === String(auth.user?.id)
  );
}
