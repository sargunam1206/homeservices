import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('cc_token'));

  useEffect(() => {
    if (!localStorage.getItem('cc_token')) return;
    api.get('/auth/me')
      .then((r) => setAdmin(r.data.admin))
      .catch(() => localStorage.removeItem('cc_token'))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('cc_token', data.token);
    setAdmin(data.admin);
  };
  const logout = () => {
    localStorage.removeItem('cc_token');
    setAdmin(null);
  };
  // can('customers', 'edit')
  const can = (module, action = 'view') => !!admin?.permissions?.[module]?.includes(action);

  return <Ctx.Provider value={{ admin, setAdmin, loading, login, logout, can }}>{children}</Ctx.Provider>;
}
