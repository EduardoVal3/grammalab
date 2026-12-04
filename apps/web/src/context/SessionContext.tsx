import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getOrCreateSessionKey,
  getStoredToken,
  setStoredToken,
} from '../api/client';
import {
  fetchCurrentUser,
  loginRequest,
  registerRequest,
  type AuthUserProfile,
  type LoginCredentials,
  type RegisterCredentials,
} from '../features/auth/authService';

interface AuthOutcome {
  user: AuthUserProfile;
  migratedAttempts: number;
}

interface SessionContextValue {
  user: AuthUserProfile | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  sessionKey: string;
  login: (credentials: LoginCredentials) => Promise<AuthOutcome>;
  register: (credentials: RegisterCredentials) => Promise<AuthOutcome>;
  logout: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(() => Boolean(getStoredToken()));
  const [sessionKey] = useState<string>(() => getOrCreateSessionKey());

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setIsRestoring(false);
      return;
    }

    let cancelled = false;
    fetchCurrentUser()
      .then((profile) => {
        if (!cancelled) setUser(profile);
      })
      .catch(() => {
        if (!cancelled) {
          setStoredToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsRestoring(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (credentials: LoginCredentials): Promise<AuthOutcome> => {
    const res = await loginRequest(credentials);
    setStoredToken(res.accessToken);
    setUser(res.user);
    return {
      user: res.user,
      migratedAttempts: res.migratedAttempts ?? 0,
    };
  }, []);

  const register = useCallback(
    async (credentials: RegisterCredentials): Promise<AuthOutcome> => {
      const res = await registerRequest(credentials);
      setStoredToken(res.accessToken);
      setUser(res.user);
      return {
        user: res.user,
        migratedAttempts: res.migratedAttempts ?? 0,
      };
    },
    [],
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isRestoring,
      sessionKey,
      login,
      register,
      logout,
    }),
    [user, isRestoring, sessionKey, login, register, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession debe utilizarse dentro de SessionProvider.');
  }
  return ctx;
}
