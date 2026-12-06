const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
).replace(/\/+$/, '');

const TOKEN_STORAGE_KEY = 'grammalab_auth_token';
const SESSION_KEY_STORAGE = 'grammalab_guest_session_key';

export class ApiError extends Error {
  readonly status: number;
  readonly isNetworkError: boolean;

  constructor(message: string, status: number, isNetworkError = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isNetworkError = isNetworkError;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Entorno sin almacenamiento persistente disponible
  }
}

export function getOrCreateSessionKey(): string {
  try {
    const existing = localStorage.getItem(SESSION_KEY_STORAGE);
    if (existing && existing.trim().length > 0) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `guest-${crypto.randomUUID()}`
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(SESSION_KEY_STORAGE, generated);
    return generated;
  } catch {
    return `guest-${Date.now()}`;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
  skipAuth?: boolean;
}

function extractReadableMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const record = payload as { message?: string | string[] };
    if (Array.isArray(record.message) && record.message.length > 0) {
      return String(record.message[0]);
    }
    if (typeof record.message === 'string' && record.message.trim().length > 0) {
      return record.message;
    }
  }
  if (status === 401) return 'Tu sesión expiró o las credenciales no coinciden.';
  if (status === 403) return 'No tienes permiso para realizar esta acción.';
  if (status === 404) return 'No encontramos el recurso solicitado.';
  if (status === 429) return 'Has realizado demasiadas solicitudes seguidas. Espera unos segundos e intenta de nuevo.';
  if (status >= 500) return 'No pudimos completar la solicitud en este momento. Intenta nuevamente.';
  return 'Ocurrió un problema al procesar tu solicitud.';
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, timeoutMs = 55_000, skipAuth = false, headers: customHeaders, ...rest } = options;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(customHeaders);
  if (body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = skipAuth ? null : getStoredToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  headers.set('x-session-key', getOrCreateSessionKey());

  const url = path.startsWith('http')
    ? path
    : `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

  try {
    const response = await fetch(url, {
      ...rest,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json().catch(() => null) : null;

    if (!response.ok) {
      throw new ApiError(extractReadableMessage(payload, response.status), response.status);
    }

    return (payload ?? undefined) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(
        'La respuesta está tardando más de lo habitual. Intenta nuevamente en unos segundos.',
        0,
        true,
      );
    }
    throw new ApiError(
      'No pudimos establecer conexión en este momento. Verifica tu red e intenta otra vez.',
      0,
      true,
    );
  } finally {
    window.clearTimeout(timer);
  }
}
