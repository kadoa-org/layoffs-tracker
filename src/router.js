// Tiny path + query router using pushState / popstate.
// Routes are app-relative ("/company/x"); the deploy prefix
// (import.meta.env.BASE_URL, "/layoffs/" in production, "/" in dev) is
// stripped on parse and added on navigation/href via withBase().
import { createContext, useCallback, useContext, useEffect, useState } from "react";

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, "");

export function withBase(path) {
  if (!BASE_PATH || !path.startsWith("/") || path.startsWith("//")) return path;
  if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return `${BASE_PATH}${path}`;
}

function stripBase(pathname) {
  if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
    return pathname.slice(BASE_PATH.length) || "/";
  }
  return pathname;
}

export function parseRoute(pathname = window.location.pathname, search = window.location.search) {
  const segments = stripBase(pathname).replace(/^\//, "").split("/").filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(search));
  const notFound = { name: "notfound", query };
  if (segments.length === 0) return { name: "overview", query };
  if (segments[0] === "company" && segments.length === 2)
    return { name: "company", slug: decodeURIComponent(segments[1]), query };
  if (segments[0] === "state" && segments.length === 2)
    return { name: "state", code: decodeURIComponent(segments[1]).toUpperCase(), query };
  if (segments[0] === "companies") {
    const page = segments.length === 1 ? 1 : /^\d+$/.test(segments[1]) ? Number(segments[1]) : NaN;
    return segments.length <= 2 && Number.isSafeInteger(page) && page > 0 ? { name: "companies", page, query } : notFound;
  }
  if (segments.length === 1 && ["states", "notices", "methodology", "about"].includes(segments[0])) return { name: segments[0], query };
  return notFound;
}

/** The address of a route's page, without its query. */
export function pagePath(route) {
  switch (route.name) {
    case "overview": return "/";
    case "company": return `/company/${route.slug}`;
    case "state": return `/state/${route.code}`;
    case "companies": return route.page === 1 ? "/companies" : `/companies/${route.page}`;
    default: return `/${route.name}`;
  }
}

export function useRoute(initialRoute) {
  const [route, setRoute] = useState(() => initialRoute ?? parseRoute());
  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    // The page was built without the query string. The 404 page stands for whatever address was asked for.
    if (initialRoute?.name !== "notfound") onPop();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return route;
}

export function navigate(pathOrUrl, { replace = false } = {}) {
  const target = withBase(pathOrUrl);
  const current = window.location.pathname + window.location.search;
  if (target === current) return;
  if (replace) {
    window.history.replaceState({}, "", target);
  } else {
    window.history.pushState({}, "", target);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function navigateDocument(path) {
  window.location.assign(withBase(path));
}

export const NavigationContext = createContext(navigate);
export const useNavigate = () => useContext(NavigationContext);

// Hook: synchronize arbitrary state <-> URL query string on a given route.
export function useQueryState(keys, initial) {
  const [state, setState] = useState(initial);

  const set = useCallback(
    (updater) => {
      setState((prev) => {
        const merged = typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
        // Reflect to URL
        const p = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
        for (const k of keys) {
          const v = merged[k];
          if (v == null || v === "" || v === initial[k]) p.delete(k);
          else p.set(k, v);
        }
        const qs = p.toString();
        const url = window.location.pathname + (qs ? `?${qs}` : "");
        window.history.replaceState({}, "", url);
        return merged;
      });
    },
    [keys, initial],
  );

  // Listen for popstate so browser nav still works
  useEffect(() => {
    const onPop = () => {
      const p = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
      setState((prev) => {
        const next = { ...initial };
        for (const k of keys) {
          const v = p.get(k);
          if (v != null && v !== "") next[k] = v;
        }
        return next;
      });
    };
    onPop();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [keys, initial]);

  return [state, set];
}
