import { readCompanyPage } from "./companyDirectory";
import { query } from "./useDatabase";

export const STATE_ROWS = 200;
const NOTICE = "id, state, company, slug, city, num_affected, received_date, effective_date, event_type, company_count, amended_date, source_url";
const NEWEST = "ORDER BY COALESCE(received_date, effective_date) DESC NULLS LAST, id";

/** What a page shows, read from the database: at build time into the page, in the browser when a visitor moves on. */
export function readPageData(db, route) {
  switch (route.name) {
    case "company": {
      const company = query(db, "SELECT * FROM companies WHERE slug = ?", [route.slug])[0] ?? null;
      return {
        company,
        asOf: exportDay(db),
        rows: query(db, `SELECT ${NOTICE}, county, ticker, parent, first_seen FROM notices WHERE slug = ? ${NEWEST}`, [route.slug]),
        // Other names the same listed company files under.
        related: company?.ticker
          ? query(db, "SELECT slug, name, notices FROM companies WHERE ticker = ? AND slug != ? ORDER BY notices DESC, slug LIMIT 12", [company.ticker, route.slug])
          : [],
      };
    }
    case "state": return {
      asOf: exportDay(db),
      meta: query(db, "SELECT * FROM states WHERE state = ?", [route.code])[0] ?? null,
      rows: query(db, `SELECT ${NOTICE} FROM notices WHERE state = ? ${NEWEST} LIMIT ${STATE_ROWS}`, [route.code]),
      years: query(db, "SELECT year, notices, workers, without_count FROM coverage WHERE state = ? ORDER BY year DESC", [route.code]),
      companies: query(db, `SELECT n.slug, c.name, COUNT(*) AS notices, SUM(n.num_affected) AS workers FROM notices n JOIN companies c ON c.slug = n.slug
        WHERE n.state = ? GROUP BY n.slug ORDER BY workers DESC NULLS LAST, notices DESC, n.slug LIMIT 25`, [route.code]),
    };
    case "states": return { rows: query(db, "SELECT * FROM states ORDER BY workers DESC") };
    case "companies": return readCompanyPage(db, route.page ?? 1);
    case "notices": return {
      rows: query(db, `SELECT ${NOTICE} FROM notices ORDER BY received_date DESC NULLS LAST, id LIMIT 501`),
      total: query(db, "SELECT COUNT(*) AS n FROM notices")[0].n,
      states: query(db, "SELECT state FROM states ORDER BY state").map(r => r.state),
    };
    case "methodology": return {
      asOf: exportDay(db),
      years: query(db, "SELECT state, year, notices, without_count FROM coverage ORDER BY state, year"),
      states: query(db, "SELECT state, notices, workers, without_count, last_filed FROM states ORDER BY state"),
    };
    default: return null;
  }
}

const exportDay = (db) => query(db, "SELECT value FROM stats WHERE key = 'generatedAt'")[0].value.slice(0, 10);
