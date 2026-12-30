import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, get, post, setUnauthorizedHandler } from '../services/api';
import { setLabTimezone } from '../utils/format';

const AuthCtx = createContext(null);
const ThemeCtx = createContext(null);

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = useCallback(() => {
    setDark((d) => {
      const n = !d;
      document.documentElement.classList.toggle('dark', n);
      localStorage.theme = n ? 'dark' : 'light';
      return n;
    });
  }, []);
  const value = useMemo(() => ({ dark, toggle }), [dark, toggle]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    try {
      const { settings: s } = await get('/settings');
      setSettings(s);
      setLabTimezone(s.timezone);
    } catch { /* settings are blocked until the password is changed */ }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { user: u } = await get('/auth/me');
      setUser(u);
      if (!u.mustChangePassword) await loadSettings();
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadSettings]);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    refresh();
  }, [refresh]);

  const login = async (username, password) => {
    const { user: u } = await post('/auth/login', { username, password });
    setUser(u);
    if (!u.mustChangePassword) await loadSettings();
    return u;
  };
  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    setUser(null);
  };

  const value = useMemo(
    () => ({ user, setUser, settings, setSettings, loading, login, logout, refresh, reloadSettings: loadSettings }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, settings, loading]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
