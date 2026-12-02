import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { api } from '../lib/api';
import { clearToken, loadToken, saveToken } from '../lib/tokenStorage';

export type User = {
  id: string;
  name: string;
  email: string;
  language: string;
};

type AuthResponse = { user: User; token: string };

type AuthContextValue = {
  user: User | null;
  token: string | null;
  loading: boolean; // true while we check for a saved login on startup
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, language: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Keeps track of who is logged in and shares it with every screen. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // On startup: if a token was saved, ask the server who it belongs to.
  useEffect(() => {
    (async () => {
      try {
        const saved = await loadToken();
        if (saved) {
          const { user } = await api<{ user: User }>('/auth/me', { token: saved });
          setUser(user);
          setToken(saved);
        }
      } catch {
        await clearToken(); // expired or invalid token
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function finishLogin({ user, token }: AuthResponse) {
    await saveToken(token);
    setToken(token);
    setUser(user);
  }

  async function login(email: string, password: string) {
    await finishLogin(await api<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }));
  }

  async function register(name: string, email: string, password: string, language: string) {
    await finishLogin(
      await api<AuthResponse>('/auth/register', {
        method: 'POST',
        body: { name, email, password, language },
      }),
    );
  }

  async function logout() {
    await clearToken();
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
