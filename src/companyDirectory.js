import { query } from "./useDatabase.js";

export const COMPANIES_PER_PAGE = 300;
export const companiesPath = (page) => page === 1 ? "/companies" : `/companies/${page}`;

const COLUMNS = "slug, name, ticker, notices, workers, last_filed FROM companies WHERE slug != 'unknown' ORDER BY workers DESC NULLS LAST, notices DESC, slug ASC";

/** Every company with a page, ranked by workers affected. Employers a state does not name have none. */
export const readCompanyDirectory = (db) => query(db, `SELECT ${COLUMNS}`);

let companies = null;
/** The same list in the browser, for searching and sorting; fetched once. */
export function loadCompanies() {
  companies ??= fetch(`${import.meta.env.BASE_URL}data/companies.json`).then((response) => {
    if (!response.ok) throw new Error(`companies.json: ${response.status}`);
    return response.json().then((rows) => rows.filter((c) => c.slug !== "unknown"));
  });
  companies.catch(() => { companies = null; });
  return companies;
}

/** One page of that list and its length: what a directory page carries, so it stays small. */
export const readCompanyPage = (db, page) => ({
  rows: query(db, `SELECT ${COLUMNS} LIMIT ? OFFSET ?`, [COMPANIES_PER_PAGE, (page - 1) * COMPANIES_PER_PAGE]),
  total: query(db, "SELECT COUNT(*) AS n FROM companies WHERE slug != 'unknown'")[0].n,
});
