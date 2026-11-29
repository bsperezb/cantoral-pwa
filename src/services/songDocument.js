// Documento .song nativo: el formulario del editor maneja título/artista/tono aparte del cuerpo,
// y aquí se separa/recompone el frontmatter para que el texto guardado siga siendo parseable.
// Las claves que el formulario controla (title, artist, key, tags, categories) se reescriben; las
// demás (capo, author, tempo, source…) se conservan tal cual.
const OWNED = new Set(['title', 'artist', 'key', 'tags', 'categories']);

/**
 * Separa un texto nativo en { preserved, body }. `preserved` = líneas de frontmatter que el
 * formulario NO controla. Si el texto no es nativo (no empieza con '---') devuelve null.
 */
export function splitNative(raw) {
  const text = raw ?? '';
  if (!text.startsWith('---')) return null;
  const end = text.indexOf('\n---', 3);
  if (end === -1) return null;

  const block = text.slice(3, end).replace(/^\r?\n/, '');
  const body = text
    .slice(end + 4)
    .replace(/^[ \t]*\r?\n/, '')
    .replace(/^(\r?\n)+/, '');

  const preserved = [];
  let skipping = false;
  for (const line of block.split('\n')) {
    const top = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*):/);
    if (top) skipping = OWNED.has(top[1]);
    else if (line.trim() === '') {
      if (skipping) continue;
    }
    if (!skipping) preserved.push(line);
  }
  while (preserved.length && preserved[preserved.length - 1].trim() === '') preserved.pop();
  return { preserved, body };
}

// Valores con ':' o '#' al inicio, comillas, etc. rompen el YAML-lite: se entrecomillan.
const needsQuotes = (v) => /^[\s'"[{>|*&!%@`-]|:\s|\s#|\s$/.test(v);
const scalar = (v) => (needsQuotes(v) ? `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : v);

/** Compone el texto nativo final: frontmatter (título, artista, tono + preservadas) + cuerpo. */
export function composeNative({ title, artist, songKey }, preserved = [], body = '') {
  const lines = ['---', `title: ${scalar(title.trim())}`];
  if (artist && artist.trim()) lines.push(`artist: ${scalar(artist.trim())}`);
  if (songKey) lines.push(`key: ${songKey}`);
  lines.push(...preserved, '---', '');
  return `${lines.join('\n')}\n${body.replace(/^(\r?\n)+/, '')}`;
}
