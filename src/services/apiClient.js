// Cliente HTTP del backend (cantoral-back). Envía cookies httpOnly (auth) con
// credentials:'include' y reintenta UNA vez tras refrescar el access token en 401.
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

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

async function request(path, { method = 'GET', body, headers } = {}, retry = false) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Access token expirado: intenta refrescar una sola vez y reintenta.
  if (res.status === 401 && !retry && !NO_REFRESH.has(path)) {
    try {
      await request('/auth/refresh', { method: 'POST' }, true);
      return request(path, { method, body, headers }, true);
    } catch {
      /* refresh falló: cae al manejo de error normal */
    }
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(data?.message || `Error ${res.status}`, res.status, data?.details);
  }
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),
};
