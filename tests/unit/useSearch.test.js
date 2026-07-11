import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ref, nextTick } from 'vue';
import { useSearch } from '../../src/composables/useSearch.js';

const SONGS = [
  { id: 'como-el-ciervo', title: 'Como el Ciervo', artist: 'Marcos Witt', tags: ['adoracion'] },
  { id: 'tu-reinaras', title: 'Tú Reinarás', artist: null, tags: ['coro'] },
  { id: 'pescador', title: 'Pescador de Hombres', artist: 'Cesáreo Gabaráin', tags: ['entrada'] },
];

/** Escribe la query y avanza los timers para disparar el debounce remoto. */
async function type(query, value) {
  query.value = value;
  await nextTick();
  await vi.advanceTimersByTimeAsync(400);
}

describe('useSearch', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sin query devuelve la fuente completa', () => {
    const { results } = useSearch(ref(SONGS));
    expect(results.value).toEqual(SONGS);
  });

  it('filtra localmente ignorando acentos y mayúsculas', async () => {
    const { query, results } = useSearch(ref(SONGS));
    await type(query, 'REINARAS');
    expect(results.value.map((s) => s.id)).toEqual(['tu-reinaras']);
  });

  it('filtra por artista y por tag', async () => {
    const { query, results } = useSearch(ref(SONGS));
    await type(query, 'gabarain');
    expect(results.value.map((s) => s.id)).toEqual(['pescador']);
    await type(query, 'adoracion');
    expect(results.value.map((s) => s.id)).toEqual(['como-el-ciervo']);
  });

  it('mezcla resultados remotos primero y aciertos locales después, sin duplicar', async () => {
    const remoteHit = { id: 'canto-por-letra', title: 'Otro Canto', artist: null, tags: [] };
    const remote = vi.fn().mockResolvedValue([remoteHit, SONGS[1]]);
    const { query, results } = useSearch(ref(SONGS), remote);

    await type(query, 'reinaras');

    expect(remote).toHaveBeenCalledWith('reinaras');
    expect(results.value.map((s) => s.id)).toEqual(['canto-por-letra', 'tu-reinaras']);
  });

  it('no llama al backend con menos de 3 caracteres', async () => {
    const remote = vi.fn().mockResolvedValue([]);
    const { query } = useSearch(ref(SONGS), remote);
    await type(query, 'ab');
    expect(remote).not.toHaveBeenCalled();
  });

  it('si el backend falla (offline) conserva los resultados locales', async () => {
    const remote = vi.fn().mockRejectedValue(new Error('network'));
    const { query, results, searching } = useSearch(ref(SONGS), remote);

    await type(query, 'ciervo');

    expect(results.value.map((s) => s.id)).toEqual(['como-el-ciervo']);
    expect(searching.value).toBe(false);
  });

  it('descarta respuestas remotas obsoletas (carrera entre términos)', async () => {
    let resolveFirst;
    const remote = vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValue([SONGS[2]]);
    const { query, results } = useSearch(ref(SONGS), remote);

    await type(query, 'primera');
    await type(query, 'pescador');
    // La primera respuesta llega tarde: no debe pisar la del término vigente.
    resolveFirst([{ id: 'obsoleto', title: 'Viejo', artist: null, tags: [] }]);
    await vi.advanceTimersByTimeAsync(0);

    expect(results.value.map((s) => s.id)).toEqual(['pescador']);
  });

  it('al borrar la query limpia lo remoto y expone searching=false', async () => {
    const remote = vi.fn().mockResolvedValue([SONGS[0]]);
    const { query, results, searching } = useSearch(ref(SONGS), remote);

    await type(query, 'ciervo');
    await type(query, '');

    expect(results.value).toEqual(SONGS);
    expect(searching.value).toBe(false);
  });
});
