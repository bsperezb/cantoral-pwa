const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ¿Es un UUID con forma válida? (el servidor lo exige para repertorios y momentos). */
export const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

/**
 * UUID v4 válido. `crypto.randomUUID` solo existe en contextos seguros (HTTPS/localhost): en HTTP por IP
 * se usa `getRandomValues` (o `Math.random` como último recurso) y se fijan los bits de versión y variante,
 * para que el id siga siendo aceptado por el servidor.
 */
export function newId() {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  if (typeof c?.getRandomValues === 'function') c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40; // versión 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
