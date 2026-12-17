import axios from "axios";

const TOKEN_KEY = "biti.token";
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } };

export const api = axios.create({ baseURL: (import.meta.env.VITE_API_URL || "") + "/api" });

api.interceptors.request.use((cfg) => {
  const t = getToken();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };
api.interceptors.response.use((r) => r, (err) => {
  if (err.response?.status === 401 && getToken() && !err.config.url.startsWith("/auth/")) onUnauthorized();
  return Promise.reject(err);
});

export function errorMessage(err, fallback = "Something went wrong. Please try again.") {
  const d = err?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x.msg?.replace(/^Value error, /, "")).filter(Boolean).join(". ") || fallback;
  if (!err?.response) return "Can't reach the server. Check your connection.";
  return fallback;
}

// Query params: drop empties, repeat arrays.
export const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null && v !== false && !(Array.isArray(v) && !v.length)));
export const paramsSerializer = { indexes: null };
export const get = (url, params, config) => api.get(url, { params: clean(params || {}), paramsSerializer, ...config }).then((r) => r.data);
