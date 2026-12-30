import axios from 'axios';

export const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 20000 });

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const url = err.config?.url || '';
    const isAuthCall = url.startsWith('/auth/login') || url.startsWith('/auth/me') || url.startsWith('/auth/forgot') || url.startsWith('/auth/reset');
    if (err.response?.status === 401 && !isAuthCall && onUnauthorized) onUnauthorized();
    return Promise.reject(err);
  }
);

/** Drops empty params so filters like staffId="" are not sent. */
export const clean = (p = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== 'all'));

export const get = (url, params) => api.get(url, { params: clean(params) }).then((r) => r.data);
export const post = (url, body) => api.post(url, body).then((r) => r.data);
export const put = (url, body) => api.put(url, body).then((r) => r.data);
export const patch = (url, body) => api.patch(url, body).then((r) => r.data);
export const del = (url, params) => api.delete(url, { params: clean(params) }).then((r) => r.data);
