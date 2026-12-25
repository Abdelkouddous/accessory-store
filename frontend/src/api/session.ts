// Admin session: the JWT lives in sessionStorage (cleared when the tab closes), never in a URL or log.
// Trade-off recorded in ADR-0003 §4: readable by scripts on the page (XSS), so the token is short-lived (8 h).
import { useCallback, useEffect, useRef, useState } from 'react';
import { login as apiLogin, me } from './endpoints';
import { ApiError, MESSAGES } from './errors';
import { configureHttp } from './http';

const KEY = 'admin_session';

export interface AdminSession { token: string; expiresAt: number; email?: string }

export function loadSession(now = Date.now()): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<AdminSession>;
    if (typeof s.token !== 'string' || !s.token || typeof s.expiresAt !== 'number' || s.expiresAt <= now) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return { token: s.token, expiresAt: s.expiresAt, email: typeof s.email === 'string' ? s.email : undefined };
  } catch {
    sessionStorage.removeItem(KEY);
    return null;
  }
}

export function saveSession(s: AdminSession): void { sessionStorage.setItem(KEY, JSON.stringify(s)); }
export function clearSession(): void { sessionStorage.removeItem(KEY); }

// Every admin request reads the token from storage at call time.
configureHttp({ getToken: () => loadSession()?.token ?? null });

export type SessionStatus = 'checking' | 'signed-out' | 'signed-in';

/** Login state for the admin. A 401 on any admin call, or reaching `expiresAt`, signs out with a notice. */
export function useAdminSession() {
  const [session, setSession] = useState<AdminSession | null>(() => loadSession());
  const [status, setStatus] = useState<SessionStatus>(() => (loadSession() ? 'checking' : 'signed-out'));
  const [notice, setNotice] = useState<string>();
  const mounted = useRef(true);

  const logout = useCallback((reason?: 'expired') => {
    clearSession();
    if (!mounted.current) return;
    setSession(null);
    setStatus('signed-out');
    setNotice(reason === 'expired' ? MESSAGES.sessionExpired : undefined);
  }, []);

  useEffect(() => {
    mounted.current = true;
    // Ignore a late 401 for a token that is no longer the current one (e.g. sent before a re-login).
    configureHttp({ onUnauthorized: (sentToken) => { if (sentToken === loadSession()?.token) logout('expired'); } });
    return () => { mounted.current = false; configureHttp({ onUnauthorized: null }); };
  }, [logout]);

  // On load with a stored session: confirm it with the server.
  useEffect(() => {
    if (status !== 'checking') return;
    me()
      .then((admin) => {
        if (!mounted.current) return;
        const current = loadSession();
        if (!current) return logout('expired');
        const next = { ...current, email: admin.email };
        saveSession(next);
        setSession(next);
        setStatus('signed-in');
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) logout('expired'); // onUnauthorized also fires
        else if (mounted.current) setStatus('signed-in'); // offline: keep the session, data loads will show errors
      });
  }, [status, logout]);

  // Sign out when the token expires, even if the tab stays open.
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => logout('expired'), Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [session, logout]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiLogin(email.trim(), password); // throws ApiError with a message to show
    const next: AdminSession = { token: res.access_token, expiresAt: Date.now() + res.expires_in * 1000, email: email.trim() };
    saveSession(next);
    setNotice(undefined);
    setSession(next);
    setStatus('signed-in');
  }, []);

  return { session, status, notice, login, logout: () => logout() };
}
