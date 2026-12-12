import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const AuthCtx = createContext(null);

export const ROLE_LABEL = { admin: 'Company admin', interviewer: 'Interviewer', candidate: 'Candidate' };
export const HOME = { admin: '/dashboard', interviewer: '/results', candidate: '/my-tests' };
export const JOB_ROLES = ['Backend Developer', 'Frontend', 'HR Recruiter', 'Mobile App', 'BDE', 'BA', 'Digital Marketing'];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const out = () => setUser(null);
    window.addEventListener('oe-logout', out);
    return () => window.removeEventListener('oe-logout', out);
  }, []);

  const login = async (email, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { email, password } });
    setToken(d.token);
    setUser(d.user);
    return d.user;
  };
  const logout = () => {
    setToken(null);
    setUser(null);
  };
  const changePassword = async (currentPassword, newPassword) => {
    const d = await api('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
    setUser(d.user);
    return d.user;
  };
  // Re-reads the signed-in user, e.g. after the resume is submitted
  const refresh = async () => setUser((await api('/auth/me')).user);
  // Authorization check used by routes and buttons (the server checks again on every request)
  const can = useCallback((...perms) => !!user && perms.some((p) => user.permissions.includes(p)), [user]);

  return <AuthCtx.Provider value={{ user, loading, login, logout, changePassword, refresh, can }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
