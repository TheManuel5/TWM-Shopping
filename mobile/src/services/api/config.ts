import Constants from 'expo-constants';
import { Platform } from 'react-native';

function inferDefaultBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return normalizeApiBaseUrl(envUrl);
  }
  const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
  const webHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  const host = Platform.OS === 'web' ? webHost || 'localhost' : metroHost || '10.0.2.2';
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

let runtimeBaseUrl = inferDefaultBaseUrl();

export function getApiBaseUrl(): string {
  return runtimeBaseUrl;
}

export function setApiBaseUrl(url: string): string {
  const normalized = normalizeApiBaseUrl(url);
  if (!normalized) {
    throw new Error('Ingresa la dirección del backend.');
  }
  runtimeBaseUrl = normalized;
  return runtimeBaseUrl;
}
