import {
  ApiError,
  apiRequest as sharedApiRequest,
  getApiBaseUrl,
  resolveApiImageUri,
  setApiBaseUrl,
} from '@/services/api';
import type {
  CatalogItem,
  ManagedCompany,
  ManagedUser,
  StateCollections,
  StateSnapshot,
  UserProfile,
} from './types';

export { ApiError, getApiBaseUrl, setApiBaseUrl };

export function resolveImageUri(src: string | undefined | null): string | undefined {
  return resolveApiImageUri(src);
}

export function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  return sharedApiRequest<T>(path, options);
}

export function getSessionProfile(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/auth/me');
}

export function loginWithRut(
  rut: string,
  password: string,
  remember = true,
): Promise<UserProfile> {
  return apiRequest<UserProfile>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ rut, password, remember }),
  });
}

export function logoutSession(): Promise<void> {
  return apiRequest<void>('/auth/logout', { method: 'POST' });
}

export function fetchStateSnapshot(): Promise<StateSnapshot> {
  return apiRequest<StateSnapshot>('/state');
}

export function commitDelta(
  revision: number,
  changes: Partial<StateCollections>,
  deleted?: Partial<Record<keyof StateCollections, string[]>>,
): Promise<StateSnapshot> {
  return apiRequest<StateSnapshot>('/state/transaction', {
    method: 'PUT',
    body: JSON.stringify({
      revision,
      changes,
      delta: true,
      ...(deleted ? { deleted } : {}),
    }),
  });
}

export function saveCatalogItem(revision: number, item: CatalogItem): Promise<StateSnapshot> {
  return commitDelta(revision, { catalog: [item] });
}

export function deleteCatalogItem(revision: number, id: string): Promise<StateSnapshot> {
  return commitDelta(revision, { catalog: [] }, { catalog: [id] });
}

export function saveUserRecord(revision: number, user: ManagedUser): Promise<StateSnapshot> {
  return commitDelta(revision, { users: [user] });
}

export function deleteUserRecord(revision: number, id: string): Promise<StateSnapshot> {
  return commitDelta(revision, { users: [] }, { users: [id] });
}

export function resetUserPassword(rut: string, next: string): Promise<void> {
  return apiRequest<void>(`/admin/database/accounts/${encodeURIComponent(rut)}/password`, {
    method: 'PUT',
    body: JSON.stringify({ next }),
  });
}

export function saveCompanyRecord(
  revision: number,
  company: ManagedCompany,
): Promise<StateSnapshot> {
  return commitDelta(revision, { companies: [company] });
}

export function deleteCompanyRecord(revision: number, id: string): Promise<StateSnapshot> {
  return commitDelta(revision, { companies: [] }, { companies: [id] });
}
