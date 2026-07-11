import { computed, ref, watch } from 'vue';

function normalize(str) {
  return (str ?? '')
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// La búsqueda remota (FTS por letra) sólo aporta con términos con algo de cuerpo;
// por debajo de esto el filtro local sobre el manifest es suficiente y gratis.
const REMOTE_MIN_CHARS = 3;
const REMOTE_DEBOUNCE_MS = 300;

/**
 * Composable de búsqueda textual sobre el manifest, con búsqueda remota opcional.
 *
 * El filtro local (título/artista/tags) responde al instante. Si se pasa
 * `remoteSearch`, además se consulta al backend (FTS por letra) con debounce;
 * sus resultados llegan rankeados por relevancia y van primero, seguidos de los
 * aciertos locales que el backend no devolvió. Si la llamada falla (offline),
 * se conservan sólo los resultados locales.
 *
 * @param {import('vue').Ref<Array<{id:string, title:string, artist?:string|null, tags?:string[]}>>} sourceRef
 * @param {(q: string) => Promise<Array>} [remoteSearch]
 */
export function useSearch(sourceRef, remoteSearch) {
  const query = ref('');
  const remoteResults = ref(null); // null = sin resultados remotos para el término actual
  const searching = ref(false);

  let timeout = null;
  let lastRequestId = 0;

  watch(query, (q) => {
    if (timeout) clearTimeout(timeout);
    const term = q.trim();
    if (!remoteSearch || term.length < REMOTE_MIN_CHARS) {
      lastRequestId += 1; // invalida respuestas en vuelo de términos anteriores
      remoteResults.value = null;
      searching.value = false;
      return;
    }
    searching.value = true;
    timeout = setTimeout(async () => {
      const requestId = ++lastRequestId;
      try {
        const items = await remoteSearch(term);
        if (requestId !== lastRequestId) return; // respuesta obsoleta
        remoteResults.value = items;
      } catch {
        if (requestId !== lastRequestId) return;
        remoteResults.value = null;
      } finally {
        if (requestId === lastRequestId) searching.value = false;
      }
    }, REMOTE_DEBOUNCE_MS);
  });

  const results = computed(() => {
    const q = normalize(query.value.trim());
    if (!q) return sourceRef.value;
    const local = sourceRef.value.filter((song) => {
      const haystack = [song.title, song.artist, (song.tags ?? []).join(' ')]
        .map(normalize)
        .join(' ');
      return haystack.includes(q);
    });
    if (!remoteResults.value) return local;
    const remoteIds = new Set(remoteResults.value.map((s) => s.id));
    return [...remoteResults.value, ...local.filter((s) => !remoteIds.has(s.id))];
  });

  return { query, results, searching };
}
