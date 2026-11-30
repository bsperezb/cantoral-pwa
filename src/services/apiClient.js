// Cliente HTTP del backend (cantoral-back). Envía cookies httpOnly (auth) con
// credentials:'include' y reintenta UNA vez tras refrescar el access token en 401.
// En producción la API vive en el mismo origen (`/api/v1`, enrutada por Traefik); en dev, en :3000.
const BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '/api/v1' : 'http://localhost:3000/api/v1');

/** Error de API con código HTTP y detalles de validación opcionales. */
export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const NO_REFRESH = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

// Un solo refresh en vuelo: el backend rota el refresh token y trata su reuso como robo
// (revoca todas las sesiones), así que 401 simultáneos NO deben refrescar cada uno por su cuenta.
let refreshing = null;
function refreshOnce() {
  refreshing ??= request('/auth/refresh', { method: 'POST' }, true).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** URL absoluta de un recurso de la API (p. ej. el audio de un canto para un <audio src>). */
export const apiUrl = (path) => `${BASE_URL}${path}`;

async function request(path, { method = 'GET', body, headers } = {}, retry = false) {
  // Un Blob/File se envía crudo (audio); cualquier otro cuerpo, como JSON.
  const isBinary = typeof Blob !== 'undefined' && body instanceof Blob;
  const contentType = isBinary
    ? body.type || 'application/octet-stream'
    : body !== undefined
      ? 'application/json'
      : undefined;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(contentType ? { 'Content-Type': contentType } : {}),
      ...headers,
    },
    body: isBinary ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Access token expirado: intenta refrescar una sola vez y reintenta.
  if (res.status === 401 && !retry && !NO_REFRESH.has(path)) {
    try {
      await refreshOnce();
      return request(path, { method, body, headers }, true);
    } catch {
      /* refresh falló: cae al manejo de error normal */
    }
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    // El backend responde { error: { message, details } }.
    const err = data?.error ?? data;
    throw new ApiError(err?.message || `Error ${res.status}`, res.status, err?.details);
  }
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),
  /** Sube un archivo (Blob/File) como cuerpo binario crudo. */
  upload: (path, blob) => request(path, { method: 'PUT', body: blob }),
};
