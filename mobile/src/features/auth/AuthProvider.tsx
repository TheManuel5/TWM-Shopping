import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { configureCatalogTransport } from '@/features/catalog/gateway';
import {
  ApiError,
  apiRequest,
  changePassword as changePasswordApi,
  getApiBaseUrl,
  getMe,
  login as loginApi,
  logout as logoutApi,
  register as registerApi,
  resetApiBaseUrl,
  setApiBaseUrl,
  subscribeApiBaseUrl,
  subscribeUnauthorized,
  type ChangePasswordPayload,
  type LoginPayload,
  type RegisterPayload,
  type UserProfile,
} from '@/services/api';

// Registrar el cliente común antes de montar CatalogProvider.
configureCatalogTransport(apiRequest);

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';
export type AccountMode = 'Comprador' | 'Vendedor';

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  accountMode: AccountMode;
  setAccountMode: (mode: AccountMode) => void;
  error: string;
  backendUrl: string;
  refreshSession: () => Promise<UserProfile | null>;
  signIn: (payload: LoginPayload) => Promise<UserProfile>;
  signUp: (payload: RegisterPayload) => Promise<UserProfile>;
  signOut: () => Promise<void>;
  updatePassword: (payload: ChangePasswordPayload) => Promise<void>;
  updateBackendUrl: (url: string) => Promise<UserProfile | null>;
  restoreDefaultBackendUrl: () => Promise<UserProfile | null>;
  registerCatalogRefresh: (fn: (() => Promise<void>) | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accountMode, setAccountMode] = useState<AccountMode>('Comprador');
  const [error, setError] = useState('');
  const [backendUrl, setBackendUrl] = useState(() => getApiBaseUrl());
  const catalogRefreshRef = useRef<(() => Promise<void>) | null>(null);
  const requestIdRef = useRef(0);

  const registerCatalogRefresh = useCallback((fn: (() => Promise<void>) | null) => {
    catalogRefreshRef.current = fn;
  }, []);

  const refreshCatalogQuietly = useCallback(async () => {
    try {
      await catalogRefreshRef.current?.();
    } catch {
      // El catálogo maneja su propio estado de error si corresponde.
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<UserProfile | null> => {
    const reqId = ++requestIdRef.current;
    setStatus((prev) => (prev === 'authenticated' ? 'authenticated' : 'loading'));
    setError('');
    try {
      const profile = await getMe();
      if (requestIdRef.current !== reqId) return null;
      setUser(profile);
      setStatus('authenticated');
      return profile;
    } catch (cause) {
      if (requestIdRef.current !== reqId) return null;
      if (cause instanceof ApiError && cause.status === 401) {
        setUser(null);
        setAccountMode('Comprador');
        setStatus('unauthenticated');
        setError('');
        return null;
      }
      setUser(null);
      setAccountMode('Comprador');
      setStatus('unauthenticated');
      setError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo verificar la sesión actual.',
      );
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const reqId = ++requestIdRef.current;
    getMe()
      .then((profile) => {
        if (!active || requestIdRef.current !== reqId) return;
        setUser(profile);
        setStatus('authenticated');
        setError('');
      })
      .catch((cause) => {
        if (!active || requestIdRef.current !== reqId) return;
        setUser(null);
        setAccountMode('Comprador');
        setStatus('unauthenticated');
        if (cause instanceof ApiError && cause.status === 401) {
          setError('');
          return;
        }
        setError(
          cause instanceof Error
            ? cause.message
            : 'No se pudo verificar la sesión actual.',
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsubUrl = subscribeApiBaseUrl((nextUrl) => {
      setBackendUrl(nextUrl);
    });
    const unsubUnauthorized = subscribeUnauthorized(() => {
      setUser(null);
      setAccountMode('Comprador');
      setStatus('unauthenticated');
      setError('Tu sesión expiró. Inicia sesión nuevamente.');
      void refreshCatalogQuietly();
    });
    return () => {
      unsubUrl();
      unsubUnauthorized();
    };
  }, [refreshCatalogQuietly]);

  const signIn = useCallback(
    async (payload: LoginPayload): Promise<UserProfile> => {
      const profile = await loginApi(payload);
      setUser(profile);
      setAccountMode('Comprador');
      setStatus('authenticated');
      setError('');
      await refreshCatalogQuietly();
      return profile;
    },
    [refreshCatalogQuietly],
  );

  const signUp = useCallback(
    async (payload: RegisterPayload): Promise<UserProfile> => {
      const created = await registerApi(payload);
      try {
        const loggedIn = await loginApi({
          rut: payload.rut,
          password: payload.password,
          remember: true,
        });
        setUser(loggedIn);
        setAccountMode('Comprador');
        setStatus('authenticated');
        setError('');
        await refreshCatalogQuietly();
        return loggedIn;
      } catch {
        return created;
      }
    },
    [refreshCatalogQuietly],
  );

  const signOut = useCallback(async () => {
    try {
      await logoutApi();
    } catch (cause) {
      if (!(cause instanceof ApiError && cause.status === 401)) {
        throw cause;
      }
    } finally {
      setUser(null);
      setAccountMode('Comprador');
      setStatus('unauthenticated');
      setError('');
      await refreshCatalogQuietly();
    }
  }, [refreshCatalogQuietly]);

  const updatePassword = useCallback(async (payload: ChangePasswordPayload) => {
    await changePasswordApi(payload);
  }, []);

  const updateBackendUrl = useCallback(
    async (url: string) => {
      const next = setApiBaseUrl(url);
      setBackendUrl(next);
      const profile = await refreshSession();
      await refreshCatalogQuietly();
      return profile;
    },
    [refreshCatalogQuietly, refreshSession],
  );

  const restoreDefaultBackendUrl = useCallback(async () => {
    const next = resetApiBaseUrl();
    setBackendUrl(next);
    const profile = await refreshSession();
    await refreshCatalogQuietly();
    return profile;
  }, [refreshCatalogQuietly, refreshSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      accountMode,
      setAccountMode,
      error,
      backendUrl,
      refreshSession,
      signIn,
      signUp,
      signOut,
      updatePassword,
      updateBackendUrl,
      restoreDefaultBackendUrl,
      registerCatalogRefresh,
    }),
    [
      backendUrl,
      accountMode,
      error,
      refreshSession,
      registerCatalogRefresh,
      restoreDefaultBackendUrl,
      signIn,
      signOut,
      signUp,
      setAccountMode,
      status,
      updateBackendUrl,
      updatePassword,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('AuthProvider no está montado.');
  }
  return ctx;
}
