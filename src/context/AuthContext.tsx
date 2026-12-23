import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { api } from '../lib/api.ts';
import {
  clearSessionToken,
  getSessionToken,
  setSessionToken,
} from '../lib/session.ts';
import type { CurrentUser, PublicConfig } from '../lib/types.ts';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: CurrentUser | null;
  unreadNotifications: number;
  config: PublicConfig | null;
  loading: boolean;
  signIn: () => Promise<void>;
  loginWithPassword: (identifier: string, password: string) => Promise<void>;
  registerWithPassword: (
    username: string,
    email: string,
    password: string,
  ) => Promise<void>;
  setupAdminAccount: (
    username: string,
    password: string,
    email?: string,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  bootstrapAdmin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await api.getPublicConfig();
      setConfig(cfg);
    } catch {
      // Keep previous config on transient network error
    }
  }, []);

  const refreshMe = useCallback(async () => {
    if (!getSessionToken() && !auth.currentUser) {
      setUser(null);
      setUnreadNotifications(0);
      return;
    }
    try {
      const data = await api.getMe();
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications);
    } catch (err) {
      console.error('Failed to sync profile:', err);
    }
  }, []);

  useEffect(() => {
    refreshConfig();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (getSessionToken()) {
        setLoading(false);
        return;
      }
      if (fbUser) {
        try {
          const data = await api.getMe();
          setUser(data.user);
          setUnreadNotifications(data.unreadNotifications);
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
        setUnreadNotifications(0);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshConfig]);

  const signIn = useCallback(async () => {
    clearSessionToken();
    await signInWithGoogle();
    await refreshMe();
    await refreshConfig();
  }, [refreshMe, refreshConfig]);

  const loginWithPassword = useCallback(
    async (identifier: string, password: string) => {
      const res = await api.loginWithPassword({ identifier, password });
      setSessionToken(res.token);
      setUser(res.user);
      await refreshMe();
      await refreshConfig();
    },
    [refreshMe, refreshConfig],
  );

  const registerWithPassword = useCallback(
    async (username: string, email: string, password: string) => {
      const res = await api.registerWithPassword({ username, email, password });
      setSessionToken(res.token);
      setUser(res.user);
      await refreshMe();
      await refreshConfig();
    },
    [refreshMe, refreshConfig],
  );

  const setupAdminAccount = useCallback(
    async (username: string, password: string, email?: string) => {
      const res = await api.setupAdmin({ username, password, email });
      setSessionToken(res.token);
      setUser(res.user);
      await refreshMe();
      await refreshConfig();
    },
    [refreshMe, refreshConfig],
  );

  const signOut = useCallback(async () => {
    clearSessionToken();
    if (auth.currentUser) {
      await logOut().catch(() => {});
    }
    setUser(null);
    setUnreadNotifications(0);
  }, []);

  const bootstrapAdmin = useCallback(async () => {
    await api.bootstrapAdmin();
    await refreshMe();
    await refreshConfig();
  }, [refreshMe, refreshConfig]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        unreadNotifications,
        config,
        loading,
        signIn,
        loginWithPassword,
        registerWithPassword,
        setupAdminAccount,
        signOut,
        refreshMe,
        refreshConfig,
        bootstrapAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
