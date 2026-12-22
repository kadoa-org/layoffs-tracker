import { useEffect, useMemo, useState } from "react";
import { readPageData } from "./pageData";
import { withBase } from "./router";
import { useDatabase } from "./useDatabase";

/** The data the build stored in a page's HTML; null when there is no such page. */
async function fetchPageData(path) {
  const response = await fetch(path);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const page = new DOMParser().parseFromString(await response.text(), "text/html");
  return JSON.parse(page.getElementById("page-data").textContent).data;
}

/**
 * What a page shows when a visitor moves to it inside the site: a few kilobytes from that page's own HTML instead of
 * the whole database. The development server has no built pages, so there the database answers.
 */
export function usePageData(route, path, enabled) {
  const [page, setPage] = useState({ path: null, data: null, error: null });
  const database = useDatabase(import.meta.env.DEV && enabled);
  const fromDatabase = useMemo(() => (import.meta.env.DEV && enabled && database.db ? readPageData(database.db, route) : null), [enabled, database.db, route]);
  useEffect(() => {
    if (import.meta.env.DEV || !enabled) return;
    let active = true;
    fetchPageData(withBase(path)).then(
      (data) => active && setPage({ path, data, error: null, missing: data === null }),
      (error) => active && setPage({ path, data: null, error }),
    );
    return () => { active = false; };
  }, [enabled, path]);
  if (import.meta.env.DEV) return { data: fromDatabase, error: database.error };
  return page.path === path ? page : { data: null, error: null };
}
