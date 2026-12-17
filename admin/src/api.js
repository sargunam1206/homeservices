import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('cc_token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  // only the super admin's choice is honoured by the server; company users are locked to their own
  const company = localStorage.getItem('cc_company');
  if (company) cfg.headers['X-Company-Id'] = company;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.data?.code === 'COMPANY_NOT_FOUND') {
      localStorage.removeItem('cc_company');
      location.href = '/';
    }
    if (err.response?.status === 401 && !location.pathname.startsWith('/login')) {
      localStorage.removeItem('cc_token');
      localStorage.removeItem('cc_company');
      location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const errMsg = (e) => e.response?.data?.message || e.message || 'Something went wrong';
export default api;
