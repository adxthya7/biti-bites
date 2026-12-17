import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getToken, setToken, setUnauthorizedHandler } from "./api";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  const logoutLocal = useCallback(() => { setToken(null); setUser(null); }, []);
  useEffect(() => { setUnauthorizedHandler(logoutLocal); }, [logoutLocal]);
  useEffect(() => {
    if (!getToken()) return;
    api.get("/users/me").then((r) => setUser(r.data)).catch(logoutLocal).finally(() => setLoading(false));
  }, [logoutLocal]);

  const value = useMemo(() => ({
    user, loading, setUser,
    async login(email, password) { const { data } = await api.post("/auth/login", { email, password }); setToken(data.access_token); setUser(data.user); return data.user; },
    async register(body) { const { data } = await api.post("/auth/register", body); setToken(data.access_token); setUser(data.user); return data.user; },
    async logout() { try { await api.post("/auth/logout"); } catch { /* token may already be invalid */ } logoutLocal(); },
  }), [user, loading, logoutLocal]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
