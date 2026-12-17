import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('cc_token'));

  const isSuper = admin?.role === 'super_admin';
  const [companies, setCompanies] = useState([]);
  const loadCompanies = useCallback(() => {
    api.get('/companies', { params: { limit: 200 } }).then((r) => setCompanies(r.data.items)).catch(() => {});
  }, []);
  useEffect(() => { if (isSuper) loadCompanies(); }, [isSuper, loadCompanies]);

  // each company can have its own colours
  useEffect(() => {
    const root = document.documentElement.style;
    for (const [name, value] of [['--navy', admin?.company?.primaryColor], ['--orange', admin?.company?.accentColor]]) {
      if (value) root.setProperty(name, value); else root.removeProperty(name);
    }
  }, [admin?.company]);

  // reload so no screen keeps showing the previous company's data
  const switchCompany = (id) => {
    if (id) localStorage.setItem('cc_company', id); else localStorage.removeItem('cc_company');
    location.reload();
  };

  useEffect(() => {
    if (!localStorage.getItem('cc_token')) return;
    api.get('/auth/me')
      .then((r) => setAdmin(r.data.admin))
      .catch(() => localStorage.removeItem('cc_token'))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    localStorage.removeItem('cc_company');
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('cc_token', data.token);
    setAdmin(data.admin);
  };
  const logout = () => {
    localStorage.removeItem('cc_token');
    localStorage.removeItem('cc_company');
    setAdmin(null);
    setCompanies([]);
  };
  // can('customers', 'edit')
  const allCompanies = isSuper && !admin.company; // super admin looking at every company: read only
  const can = (module, action = 'view') =>
    !!admin?.permissions?.[module]?.includes(action) && !(allCompanies && action !== 'view' && module !== 'companies');

  return <Ctx.Provider value={{ admin, setAdmin, loading, login, logout, can, isSuper, allCompanies, companies, loadCompanies, switchCompany }}>{children}</Ctx.Provider>;
}
