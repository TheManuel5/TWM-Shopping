import Constants from 'expo-constants';
import { Platform } from 'react-native';

const STORAGE_KEY = 'shopping.mobile.apiBaseUrl';

type BaseUrlListener = (url: string) => void;
const listeners = new Set<BaseUrlListener>();

function inferDefaultBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return normalizeApiBaseUrl(envUrl);
  }
  const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
  const host = Platform.OS === 'web' ? 'localhost' : metroHost || '10.0.2.2';
  return `http://${host}:5156/api`;
}

export function normalizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('Ingresa una URL válida, por ejemplo http://192.168.1.50:5156/api');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('La dirección del backend debe usar http:// o https://.');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  const apiPath = cleanPath.endsWith('/api') ? cleanPath : `${cleanPath}/api`;
  return `${parsed.origin}${apiPath}`;
}

function readWebStorage(): string {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage.getItem(STORAGE_KEY) || '';
    }
  } catch {
    // Ignorar entornos sin acceso a almacenamiento web.
  }
  return '';
}

function writeWebStorage(value: string) {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      if (value) globalThis.localStorage.setItem(STORAGE_KEY, value);
      else globalThis.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignorar entornos sin acceso a almacenamiento web.
  }
}

const defaultBaseUrl = inferDefaultBaseUrl();
let runtimeBaseUrl = (() => {
  const persisted = readWebStorage();
  if (!persisted) return defaultBaseUrl;
  try {
    return normalizeApiBaseUrl(persisted);
  } catch {
    return defaultBaseUrl;
  }
})();

export function getDefaultApiBaseUrl(): string {
  return defaultBaseUrl;
}

export function getApiBaseUrl(): string {
  return runtimeBaseUrl;
}

export function setApiBaseUrl(url: string): string {
  const normalized = normalizeApiBaseUrl(url);
  if (!normalized) {
    throw new Error('Ingresa la dirección del backend.');
  }
  runtimeBaseUrl = normalized;
  writeWebStorage(normalized);
  listeners.forEach((listener) => listener(runtimeBaseUrl));
  return runtimeBaseUrl;
}

export function resetApiBaseUrl(): string {
  runtimeBaseUrl = defaultBaseUrl;
  writeWebStorage('');
  listeners.forEach((listener) => listener(runtimeBaseUrl));
  return runtimeBaseUrl;
}

export function subscribeApiBaseUrl(listener: BaseUrlListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
