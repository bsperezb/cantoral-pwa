import { describe, it, expect } from 'vitest';
import { canManageSongMedia } from '../../src/services/songPermissions.js';

const auth = (perms, id = 5) => ({
  can: (p) => perms.includes(p),
  user: id == null ? null : { id },
});

describe('canManageSongMedia (misma regla que assertCanManageMedia del servidor)', () => {
  it('songs:edit gestiona el audio de cualquier canto', () => {
    expect(canManageSongMedia(auth(['songs:edit']), 99)).toBe(true);
    expect(canManageSongMedia(auth(['songs:edit']), null)).toBe(true);
  });

  it('songs:create solo sobre un canto propio (el id puede venir como número o texto)', () => {
    expect(canManageSongMedia(auth(['songs:create'], 5), 5)).toBe(true);
    expect(canManageSongMedia(auth(['songs:create'], 5), '5')).toBe(true);
    expect(canManageSongMedia(auth(['songs:create'], '5'), 5)).toBe(true);
  });

  it('songs:create sobre un canto ajeno o de autor desconocido NO', () => {
    expect(canManageSongMedia(auth(['songs:create'], 5), 6)).toBe(false);
    expect(canManageSongMedia(auth(['songs:create'], 5), null)).toBe(false);
    expect(canManageSongMedia(auth(['songs:create'], 5), undefined)).toBe(false);
  });

  it('sin permisos de cantos o sin sesión NO', () => {
    expect(canManageSongMedia(auth(['songs:read'], 5), 5)).toBe(false);
    expect(canManageSongMedia(auth([], null), 5)).toBe(false);
  });
});
