import { getApiBaseUrl } from './config';

export class ApiError extends Error {
  status: number;
  details?: Record<string, string[]>;

  constructor(message: string, status = 0, details?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export interface ApiRequestOptions extends RequestInit {
  baseUrlOverride?: string;
  timeoutMs?: number;
  skipUnauthorizedEvent?: boolean;
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function notifyUnauthorized() {
  unauthorizedListeners.forEach((listener) => listener());
}

export function resolveApiImageUri(src: string | undefined | null): string | undefined {
  if (!src || src.includes('/catalog/placeholder.svg')) return undefined;
  if (/^(https?:|data:|file:|content:)/i.test(src)) return src;
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return undefined;
  const origin = baseUrl.replace(/\/api$/i, '');
  return `${origin}${src.startsWith('/') ? '' : '/'}${src}`;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as {
    message?: string;
    errors?: Record<string, string[]>;
  } | null;

  const fieldErrors = body?.errors ? Object.values(body.errors).flat().join(' ') : '';
  if (response.status === 401) {
    return new ApiError(
      body?.message || 'Inicia sesión para continuar en Shopping.',
      401,
      body?.errors,
    );
  }
  if (response.status === 403) {
    return new ApiError(
      body?.message || 'Tu cuenta no tiene permisos para realizar esta acción.',
      403,
      body?.errors,
    );
  }
  if (response.status === 409) {
    return new ApiError(
      body?.message || 'Los datos cambiaron en el servidor. Recarga e inténtalo otra vez.',
      409,
      body?.errors,
    );
  }
  if (response.status === 429) {
    return new ApiError(
      body?.message || 'Demasiados intentos seguidos. Espera un momento e intenta de nuevo.',
      429,
      body?.errors,
    );
  }

  return new ApiError(
    body?.message || fieldErrors || `La API respondió ${response.status}.`,
    response.status,
    body?.errors,
  );
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const baseUrl = (options.baseUrlOverride ?? getApiBaseUrl()).replace(/\/+$/, '');
  if (!baseUrl) {
    throw new ApiError(
      'Configura la dirección del backend en Mi cuenta o EXPO_PUBLIC_API_URL en mobile/.env.local.',
      0,
    );
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const { baseUrlOverride: _ignored, timeoutMs = 30000, skipUnauthorizedEvent, ...fetchInit } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const isFormData = typeof FormData !== 'undefined' && fetchInit.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(fetchInit.headers as Record<string, string> | undefined),
  };

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${normalizedPath}`, {
      ...fetchInit,
      credentials: 'include',
      headers,
      signal: fetchInit.signal ?? controller.signal,
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'AbortError') {
      throw new ApiError('La conexión tardó demasiado. Verifica tu red y el servidor.', 0);
    }
    throw new ApiError(
      'No se pudo conectar con la API. Verifica la IP local del servidor y que el backend esté activo.',
      0,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const error = await parseErrorResponse(response);
    if (response.status === 401 && !skipUnauthorizedEvent) {
      notifyUnauthorized();
    }
    throw error;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const apiGet = <T>(path: string, options?: ApiRequestOptions) =>
  apiRequest<T>(path, { ...options, method: 'GET' });

export const apiPost = <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
  apiRequest<T>(path, {
    ...options,
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const apiPut = <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
  apiRequest<T>(path, {
    ...options,
    method: 'PUT',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const apiDelete = <T>(path: string, options?: ApiRequestOptions) =>
  apiRequest<T>(path, { ...options, method: 'DELETE' });
