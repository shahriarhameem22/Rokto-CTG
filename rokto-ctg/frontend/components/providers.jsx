"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";

const Lang = createContext(null);
const Auth = createContext(null);

export function Providers({ initialLang, children }) {
  const [lang, setLangState] = useState(initialLang);
  const [user, setUser] = useState(undefined); // undefined = still checking
  const [areas, setAreas] = useState([]);

  const setLang = (next) => {
    setLangState(next);
    document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    if (user) api("/me", { method: "PATCH", body: { language: next } }).catch(() => {});
  };
  const loadAreas = useCallback(() => api("/areas").then(setAreas).catch(() => {}), []);
  useEffect(() => {
    api("/auth/me").then((r) => setUser(r.user)).catch(() => setUser(null));
    loadAreas();
  }, [loadAreas]);

  const t = (en, bn) => (lang === "bn" ? bn : en);
  const locale = lang === "bn" ? "bn-BD" : "en-GB";
  const fmt = (value, options) => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Dhaka", ...options }).format(new Date(value));
  const tools = {
    lang, setLang, t, areas, loadAreas,
    pair: (p) => (p ? t(p[0], p[1]) : ""),
    num: (n) => new Intl.NumberFormat(locale).format(n),
    areaName: (a) => (a ? t(a.name, a.name_bn) : ""),
    day: (v) => fmt(v, { day: "numeric", month: "short", year: "numeric" }),
    time: (v) => fmt(v, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }),
  };
  return (
    <Lang.Provider value={tools}>
      <Auth.Provider value={{ user, setUser }}>{children}</Auth.Provider>
    </Lang.Provider>
  );
}

export const useLang = () => useContext(Lang);
export const useAuth = () => useContext(Auth);

/** Sends visitors to the login page, then back here. Returns the user once known. */
export function useMember(roles) {
  const { user } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const allowed = user && (!roles || roles.includes(user.role));
  useEffect(() => {
    if (user === null) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (user && !allowed) router.replace("/dashboard");
  }, [user, allowed, path, router]);
  return allowed ? user : null;
}

/** Load data, with optional refresh every few seconds while the tab is visible. */
export function useLoad(path, every = 0) {
  const [state, setState] = useState({ data: null, error: null });
  const reload = useCallback(() => {
    if (!path) return Promise.resolve();
    return api(path).then((data) => setState({ data, error: null }))
      .catch((error) => setState((s) => ({ data: error.status === 404 ? null : s.data, error })));
  }, [path]);
  useEffect(() => {
    setState({ data: null, error: null });
    reload();
    if (!every) return;
    const timer = setInterval(() => document.visibilityState === "visible" && reload(), every * 1000);
    return () => clearInterval(timer);
  }, [reload, every]);
  return { ...state, reload, setData: (data) => setState({ data, error: null }) };
}
