import { apiGet, apiPost, apiPut, apiRequest } from './client';
import { getApiBaseUrl, normalizeApiBaseUrl } from './config';
import type {
  ChangePasswordPayload,
  GeographyCollection,
  LoginPayload,
  RegisterPayload,
  UserProfile,
} from './types';

export function login(payload: LoginPayload): Promise<UserProfile> {
  return apiPost<UserProfile>(
    '/auth/login',
    {
      rut: payload.rut.trim(),
      password: payload.password,
      remember: Boolean(payload.remember),
    },
    { skipUnauthorizedEvent: true },
  );
}

export function register(payload: RegisterPayload): Promise<UserProfile> {
  return apiPost<UserProfile>('/auth/register', payload, {
    skipUnauthorizedEvent: true,
  });
}

export function getMe(): Promise<UserProfile> {
  return apiGet<UserProfile>('/auth/me', { skipUnauthorizedEvent: true });
}

export function logout(): Promise<void> {
  return apiPost<void>('/auth/logout', undefined, {
    skipUnauthorizedEvent: true,
  });
}

export function changePassword(payload: ChangePasswordPayload): Promise<void> {
  return apiPut<void>('/auth/password', payload, {
    skipUnauthorizedEvent: true,
  });
}

export async function fetchGeography(): Promise<GeographyCollection> {
  const geo = await apiGet<Partial<GeographyCollection>>('/state/geography', {
    skipUnauthorizedEvent: true,
  });
  return {
    regions: Array.isArray(geo?.regions) ? geo.regions : [],
    provinces: Array.isArray(geo?.provinces)
      ? geo.provinces.map((province) => ({
          ...province,
          id_region: province.id_region ?? province.region_id ?? 0,
        }))
      : [],
    communes: Array.isArray(geo?.communes)
      ? geo.communes.map((commune) => ({
          ...commune,
          id_provincia: commune.id_provincia ?? commune.provincia_id ?? 0,
        }))
      : [],
  };
}

export interface ConnectionCheckResult {
  url: string;
  apiOk: boolean;
  dbOk: boolean;
  message: string;
}

export async function testBackendConnection(rawUrl?: string): Promise<ConnectionCheckResult> {
  const targetUrl = rawUrl ? normalizeApiBaseUrl(rawUrl) : getApiBaseUrl();
  if (!targetUrl) {
    throw new Error('Ingresa la dirección del backend.');
  }
  await apiRequest<{ status: string }>('/health', {
    baseUrlOverride: targetUrl,
    timeoutMs: 8000,
    skipUnauthorizedEvent: true,
  });

  try {
    await apiRequest<{ status: string }>('/health/database', {
      baseUrlOverride: targetUrl,
      timeoutMs: 8000,
      skipUnauthorizedEvent: true,
    });
    return {
      url: targetUrl,
      apiOk: true,
      dbOk: true,
      message: 'API y PostgreSQL conectados correctamente.',
    };
  } catch {
    return {
      url: targetUrl,
      apiOk: true,
      dbOk: false,
      message: 'API en línea, pero PostgreSQL no respondió en /api/health/database.',
    };
  }
}
