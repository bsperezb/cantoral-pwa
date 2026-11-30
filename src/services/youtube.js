// Enlace de YouTube de un canto. Mismas reglas que el backend (utils/youtube.js): se acepta solo un
// enlace de YouTube (o un ID de 11 caracteres) y se trabaja con el ID; el enlace se arma aquí.
const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/** ID de 11 caracteres o null si no es un enlace de YouTube válido. */
export function parseYoutubeId(input) {
  const text = String(input ?? '').trim();
  if (!text) return null;
  if (ID_RE.test(text)) return text;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase();
  let id = null;
  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1];
  } else if (HOSTS.has(host)) {
    const [, kind, second] = url.pathname.split('/');
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (['shorts', 'embed', 'live', 'v'].includes(kind)) id = second;
  }
  return id && ID_RE.test(id) ? id : null;
}

/** Enlace para abrir el video en YouTube. */
export const youtubeWatchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
