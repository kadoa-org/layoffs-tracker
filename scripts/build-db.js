/**
 * Build the client-side SQLite database from the viz JSON files exported by the
 * dataset's vizDataExporter.
 *
 * Run:
 *   bun scripts/build-db.js
 *
 * Memory strategy:
 * - `notices` is the raw row store (one row per filing). Always queried with
 *   tight WHERE + LIMIT clauses, never `SELECT * FROM notices`.
 * - `timeline_monthly` / `timeline_yearly` are pre-aggregated buckets. The
 *   Overview chart reads those rows, never the
 *   underlying notices.
 * - `top_layoffs_*` are pre-sliced leaderboards (top 100 by num_affected within
 *   YTD / 12m / all-time), so the Overview leaderboard reads at most 100 rows.
 * - `companies` / `states` are already aggregates.
 *
 * Result: the Overview page touches a few hundred rows in total.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import initSqlJs from "sql.js";
import { companySlug } from "../src/slug.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "public", "data");

// Canonical NAICS 2-digit sectors (census.gov/naics). The manufacturing,
// retail, and transportation sectors span code ranges, so 31/32/33, 44/45,
// 48/49 all collapse to one label.
const NAICS_SECTORS = {
  11: "Agriculture, Forestry & Fishing",
  21: "Mining, Quarrying, Oil & Gas",
  22: "Utilities",
  23: "Construction",
  31: "Manufacturing",
  32: "Manufacturing",
  33: "Manufacturing",
  42: "Wholesale Trade",
  44: "Retail Trade",
  45: "Retail Trade",
  48: "Transportation & Warehousing",
  49: "Transportation & Warehousing",
  51: "Information",
  52: "Finance & Insurance",
  53: "Real Estate & Rental",
  54: "Professional & Technical Services",
  55: "Management of Companies",
  56: "Administrative & Waste Services",
  61: "Educational Services",
  62: "Health Care & Social Assistance",
  71: "Arts, Entertainment & Recreation",
  72: "Accommodation & Food Services",
  81: "Other Services",
  92: "Public Administration",
};

// Keyword fallback for industry strings that carry no NAICS code (e.g. "Retail
// Trade", "Call Center"). Ordered: first match wins.
//
// Order matters. Professional & Technical and Administrative & Waste sit
// BEFORE Information so "Technical Services" and "Remediation Services" land
// in the right bucket. Information itself is word-boundaried — bare /tech/
// caught "Technical" and bare /media/ caught "remediation", which silently
// inflated Information by ~3x and gutted the other two sectors.
const NAICS_KEYWORDS = [
  [/manufactur|pharmaceutical|factory|plant/, "Manufacturing"],
  [/wholesale/, "Wholesale Trade"],
  [/\bretail\b|\bstore\b/, "Retail Trade"],
  [/health|hospital|medical|\bcare\b|nursing|clinic/, "Health Care & Social Assistance"],
  [/transport|warehous|logistic|trucking|airline|aviation/, "Transportation & Warehousing"],
  [/construction|contractor/, "Construction"],
  [/financ|insurance|\bbank|credit|invest/, "Finance & Insurance"],
  [
    /professional|scientific|\btechnical\b|engineering|consulting|legal|account|research/,
    "Professional & Technical Services",
  ],
  [/administrativ|\bwaste\b|remediation|call center|staffing|janitorial|security/, "Administrative & Waste Services"],
  [/\binformation\b|software|\btelecom|\binternet\b|publish|broadcast|\bnewspaper\b|\bIT\b|data center/, "Information"],
  [/accommodation|food|restaurant|hotel|hospitality|catering/, "Accommodation & Food Services"],
  [/education|school|university|college|academ/, "Educational Services"],
  [/real estate|rental|leasing/, "Real Estate & Rental"],
  [/arts|entertainment|recreation|casino|gaming|fitness/, "Arts, Entertainment & Recreation"],
  [/agricultur|forestry|fishing|farm/, "Agriculture, Forestry & Fishing"],
  [/mining|quarry|\boil\b|natural gas|petroleum/, "Mining, Quarrying, Oil & Gas"],
  [/utilit|electric power|power generation|\bwater supply\b/, "Utilities"],
  [/management of companies|headquarters|holding/, "Management of Companies"],
  [/public admin|government|municipal/, "Public Administration"],
];

// Map a messy industry string to a canonical NAICS sector, or null.
function naicsSector(raw) {
  if (!raw) return null;
  const code = String(raw).match(/\b(\d{2})(?:[-,\s]*\d+)?/);
  if (code && NAICS_SECTORS[Number(code[1])]) return NAICS_SECTORS[Number(code[1])];
  const lower = String(raw).toLowerCase();
  for (const [re, sector] of NAICS_KEYWORDS) if (re.test(lower)) return sector;
  return null;
}

async function main() {
  const SQL = await initSqlJs();
  const db = new SQL.Database();

  // 1 KB pages cut padding overhead on tall narrow tables.
  db.run("PRAGMA page_size = 1024");
  db.run("PRAGMA journal_mode = OFF");
  db.run("PRAGMA synchronous = OFF");

  // ── Schema ────────────────────────────────────────────────────────────────
  // `company_count` holds a count the notice gives for the whole company; `num_affected` is then unknown.
  db.run(`
    CREATE TABLE notices (
      id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      company TEXT NOT NULL,
      city TEXT,
      county TEXT,
      num_affected INTEGER,
      received_date TEXT,
      effective_date TEXT,
      event_type TEXT,
      slug TEXT NOT NULL,
      ticker TEXT,
      parent TEXT,
      company_count INTEGER,
      amended_date TEXT,
      first_seen TEXT,
      source_url TEXT
    )
  `);
  db.run(`
    CREATE TABLE companies (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      ticker TEXT,
      parent TEXT,
      notices INTEGER,
      workers INTEGER,
      without_count INTEGER,
      states INTEGER,
      last_filed TEXT,
      first_filed TEXT
    )
  `);
  db.run(`
    CREATE TABLE states (
      state TEXT PRIMARY KEY,
      agency TEXT,
      notices INTEGER,
      workers INTEGER,
      companies INTEGER,
      last_filed TEXT,
      first_filed TEXT,
      coverage TEXT,
      without_count INTEGER,
      source_url TEXT
    )
  `);
  db.run(`
    CREATE TABLE coverage (
      state TEXT NOT NULL,
      year INTEGER NOT NULL,
      notices INTEGER NOT NULL,
      workers INTEGER,
      without_count INTEGER NOT NULL,
      PRIMARY KEY (state, year)
    )
  `);
  db.run(`
    CREATE TABLE stats (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);
  // Pre-aggregated timeline buckets. month is "YYYY-MM"; year is "YYYY".
  db.run(`
    CREATE TABLE timeline_monthly (
      month TEXT PRIMARY KEY,
      notices INTEGER NOT NULL,
      workers INTEGER NOT NULL
    )
  `);
  db.run(`
    CREATE TABLE timeline_yearly (
      year TEXT PRIMARY KEY,
      notices INTEGER NOT NULL,
      workers INTEGER NOT NULL
    )
  `);
  // Pre-sliced leaderboards. range is one of "ytd" / "12m" / "all".
  db.run(`
    CREATE TABLE top_layoffs (
      range TEXT NOT NULL,
      rank INTEGER NOT NULL,
      id TEXT NOT NULL,
      state TEXT NOT NULL,
      company TEXT NOT NULL,
      city TEXT,
      num_affected INTEGER NOT NULL,
      received_date TEXT,
      effective_date TEXT,
      event_type TEXT,
      PRIMARY KEY (range, rank)
    )
  `);

  // Indexes only on access paths the UI actually walks.
  // - idx_notices_received: recent-filings LIMIT 15 on Overview, State page sort.
  // - idx_notices_state: State page lookups.
  // (Sorting by num_affected happens once at build time for top_layoffs, so we
  // don't pay the bytes for a runtime workers index.)
  db.run("CREATE INDEX idx_notices_received ON notices(received_date DESC)");
  db.run("CREATE INDEX idx_notices_state ON notices(state)");
  // Company page looks up every notice for a slug by exact match. Precomputing
  // the slug (same fn as links/prerender) and indexing it is what makes that
  // lookup correct — deriving a LIKE prefix from the slug can't match raw names
  // whose punctuation/suffix is stripped by companySlug (e.g. "AT&T" -> "att").
  db.run("CREATE INDEX idx_notices_slug ON notices(slug)");

  // ── Load JSON ─────────────────────────────────────────────────────────────
  const notices = JSON.parse(readFileSync(join(DATA_DIR, "notices.json"), "utf-8"));
  const companies = JSON.parse(readFileSync(join(DATA_DIR, "companies.json"), "utf-8"));
  const states = JSON.parse(readFileSync(join(DATA_DIR, "states.json"), "utf-8"));
  const stats = JSON.parse(readFileSync(join(DATA_DIR, "stats.json"), "utf-8"));
  const coverage = JSON.parse(readFileSync(join(DATA_DIR, "coverage.json"), "utf-8"));
  // Every window ends the day the data was exported, not the day the site is built.
  const now = new Date(stats.generatedAt);

  // ── Insert notices ────────────────────────────────────────────────────────
  const noticeStmt = db.prepare("INSERT INTO notices VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  db.run("BEGIN");
  for (const n of notices) {
    // Links are built from the name, pages from the exported slug: both must agree or a page is unreachable.
    if (n.slug !== (companySlug(n.company) || "unknown")) throw new Error(`notice ${n.id}: slug ${n.slug} does not match "${n.company}"`);
    noticeStmt.run([
      n.id,
      n.state,
      n.company,
      n.city ?? null,
      n.county ?? null,
      n.num_affected ?? null,
      n.received_date ?? null,
      n.effective_date ?? null,
      n.event_type ?? null,
      n.slug,
      n.ticker ?? null,
      n.parent ?? null,
      n.company_count ?? null,
      n.amended_date ?? null,
      n.first_seen ?? null,
      n.source_url ?? null,
    ]);
  }
  db.run("COMMIT");
  noticeStmt.free();

  // ── Insert companies ─────────────────────────────────────────────────────
  const compStmt = db.prepare("INSERT INTO companies VALUES (?,?,?,?,?,?,?,?,?,?)");
  db.run("BEGIN");
  for (const c of companies) {
    compStmt.run([
      c.slug,
      c.name,
      c.ticker,
      c.parent,
      c.notices,
      c.workers,
      c.without_count,
      c.states,
      c.last_filed ?? null,
      c.first_filed ?? null,
    ]);
  }
  db.run("COMMIT");
  compStmt.free();

  // ── Insert states ────────────────────────────────────────────────────────
  const stateStmt = db.prepare("INSERT INTO states VALUES (?,?,?,?,?,?,?,?,?,?)");
  db.run("BEGIN");
  for (const s of states) {
    stateStmt.run([
      s.state,
      s.agency ?? null,
      s.notices,
      s.workers,
      s.companies ?? null,
      s.last_filed ?? null,
      s.first_filed ?? null,
      s.coverage ?? null,
      s.without_count,
      s.source_url ?? null,
    ]);
  }
  db.run("COMMIT");
  stateStmt.free();

  for (const c of coverage) db.run("INSERT INTO coverage VALUES (?,?,?,?,?)", [c.state, c.year, c.notices, c.workers, c.without_count]);

  // ── Insert stats KV ──────────────────────────────────────────────────────
  const statsStmt = db.prepare("INSERT INTO stats VALUES (?, ?)");
  for (const [k, v] of Object.entries(stats)) {
    statsStmt.run([k, typeof v === "string" ? v : JSON.stringify(v)]);
  }
  statsStmt.free();

  // ── Build aggregates from the inserted notices table ──────────────────────
  // A notice counts in the month the state received it, or in the month of its layoff date when a state gives no filing
  // date. Layoff dates still to come are left out, so the chart never runs past the current month.
  const todayMonth = stats.generatedAt.slice(0, 7);
  const todayYear = todayMonth.slice(0, 4);
  const bucketExpr = "COALESCE(received_date, effective_date)";
  db.run(
    `INSERT INTO timeline_monthly (month, notices, workers)
     SELECT substr(${bucketExpr}, 1, 7) AS month,
            COUNT(*) AS notices,
            COALESCE(SUM(num_affected), 0) AS workers
     FROM notices
     WHERE ${bucketExpr} IS NOT NULL
       AND substr(${bucketExpr}, 1, 7) <= ?
     GROUP BY month
     ORDER BY month`,
    [todayMonth],
  );
  db.run(
    `INSERT INTO timeline_yearly (year, notices, workers)
     SELECT substr(${bucketExpr}, 1, 4) AS year,
            COUNT(*) AS notices,
            COALESCE(SUM(num_affected), 0) AS workers
     FROM notices
     WHERE ${bucketExpr} IS NOT NULL
       AND substr(${bucketExpr}, 1, 4) <= ?
     GROUP BY year
     ORDER BY year`,
    [todayYear],
  );

  // Top layoffs leaderboards. Three ranges, top 100 each.
  const ytdCutoff = `${now.getUTCFullYear()}-01-01`;
  const m12 = new Date(now);
  m12.setUTCMonth(m12.getUTCMonth() - 12);
  const m12Cutoff = m12.toISOString().slice(0, 10);

  const ranges = [
    { name: "ytd", cutoff: ytdCutoff },
    { name: "12m", cutoff: m12Cutoff },
    { name: "all", cutoff: null },
  ];
  const topStmt = db.prepare("INSERT INTO top_layoffs VALUES (?,?,?,?,?,?,?,?,?,?)");
  db.run("BEGIN");
  for (const r of ranges) {
    const where = r.cutoff
      ? "WHERE num_affected IS NOT NULL AND num_affected > 0 AND COALESCE(received_date, effective_date) >= ?"
      : "WHERE num_affected IS NOT NULL AND num_affected > 0";
    const sql = `SELECT id, state, company, city, num_affected, received_date, effective_date, event_type
                 FROM notices
                 ${where}
                 ORDER BY num_affected DESC
                 LIMIT 100`;
    const stmt = db.prepare(sql);
    if (r.cutoff) stmt.bind([r.cutoff]);
    let rank = 1;
    while (stmt.step()) {
      const row = stmt.getAsObject();
      topStmt.run([
        r.name,
        rank,
        row.id,
        row.state,
        row.company,
        row.city ?? null,
        row.num_affected,
        row.received_date ?? null,
        row.effective_date ?? null,
        row.event_type ?? null,
      ]);
      rank += 1;
    }
    stmt.free();
  }
  db.run("COMMIT");
  topStmt.free();

  // ── Emit overview.json — the static landing-page payload ──────────────────
  // Reddit visitors should never have to download sql.js + the full DB just to
  // see the dashboard. The Overview page reads this small JSON instead; sql.js
  // is loaded on-demand only when the user navigates to a deeper page.
  const overviewTimeline = {
    monthly: db
      .exec("SELECT month AS key, notices, workers FROM timeline_monthly ORDER BY month")[0]
      .values.map(([key, notices, workers]) => ({ key, notices, workers })),
    yearly: db
      .exec("SELECT year AS key, notices, workers FROM timeline_yearly ORDER BY year")[0]
      .values.map(([key, notices, workers]) => ({ key, notices, workers })),
  };
  const overviewTopByRange = {};
  for (const r of ["ytd", "12m", "all"]) {
    const rows = db.exec(
      `SELECT id, state, company, city, num_affected, received_date, effective_date, event_type
         FROM top_layoffs WHERE range = ? ORDER BY rank LIMIT 25`,
      [r],
    )[0];
    overviewTopByRange[r] = rows
      ? rows.values.map(([id, state, company, city, num_affected, received_date, effective_date, event_type]) => ({
          id,
          state,
          company,
          city,
          num_affected,
          received_date,
          effective_date,
          event_type,
        }))
      : [];
  }
  // Pre-compute the YTD / 12m / all totals so the Leaderboard header doesn't
  // need a SQL connection to show the "X workers" headline. We reuse the
  // cutoffs computed above for the top_layoffs slices.
  const totals = {};
  totals.ytd = db.exec(
    `SELECT COALESCE(SUM(num_affected), 0) FROM notices
     WHERE num_affected > 0 AND COALESCE(received_date, effective_date) >= ?`,
    [ytdCutoff],
  )[0].values[0][0];
  totals["12m"] = db.exec(
    `SELECT COALESCE(SUM(num_affected), 0) FROM notices
     WHERE num_affected > 0 AND COALESCE(received_date, effective_date) >= ?`,
    [m12Cutoff],
  )[0].values[0][0];
  totals.all = db.exec(`SELECT COALESCE(SUM(num_affected), 0) FROM notices WHERE num_affected > 0`)[0].values[0][0];

  const overviewRecent = db
    .exec(
      `SELECT id, state, company, city, num_affected, received_date, effective_date, event_type
       FROM notices WHERE received_date IS NOT NULL
       ORDER BY received_date DESC, effective_date DESC NULLS LAST, company ASC LIMIT 15`,
    )[0]
    .values.map(([id, state, company, city, num_affected, received_date, effective_date, event_type]) => ({
      id,
      state,
      company,
      city,
      num_affected,
      received_date,
      effective_date,
      event_type,
    }));

  // Per-state stats for the choropleth/bubble map. We carry both all-time and
  // trailing-12-month figures so the map can size bubbles by recent activity
  // while still distinguishing three states of coverage:
  //   - no notices at all  -> hatched ("no public WARN data")
  //   - notices, no counts -> marked ("reports notices, not worker counts")
  //   - notices + counts   -> proportional bubble
  const stateStatsRows = db.exec(
    `SELECT state,
            COUNT(*) AS notices_all,
            COALESCE(SUM(num_affected), 0) AS workers_all,
            SUM(CASE WHEN COALESCE(received_date, effective_date) >= ? THEN 1 ELSE 0 END) AS notices_12,
            COALESCE(SUM(CASE WHEN COALESCE(received_date, effective_date) >= ? AND num_affected > 0
                              THEN num_affected ELSE 0 END), 0) AS workers_12
     FROM notices
     GROUP BY state`,
    [m12Cutoff, m12Cutoff],
  )[0];
  const stateStats = {};
  if (stateStatsRows) {
    for (const [state, nAll, wAll, n12, w12] of stateStatsRows.values) {
      stateStats[state] = { noticesAll: nAll, workersAll: wAll, notices12mo: n12, workers12mo: w12 };
    }
  }

  // Layoffs by NAICS sector, aggregated from the notices that carry an industry.
  // Coverage is partial (only states that report industry), so the component
  // frames it as "among notices with reported industry".
  const sectorMap = new Map();
  let classified = 0;
  for (const n of notices) {
    const sector = naicsSector(n.industry);
    if (!sector) continue;
    classified++;
    const cur = sectorMap.get(sector) ?? { sector, notices: 0, workers: 0 };
    cur.notices += 1;
    cur.workers += n.num_affected ?? 0;
    sectorMap.set(sector, cur);
  }
  const sectors = [...sectorMap.values()].sort((a, b) => b.workers - a.workers);

  // Headline figures for the landing page: the trailing 12 months against the 12 before. Coverage grows as state
  // feeds are added, so the comparison only counts states that already reported in the earlier window; a state
  // joining the dataset must not read as a rise in layoffs.
  const m24 = new Date(now);
  m24.setUTCMonth(m24.getUTCMonth() - 24);
  const m24Cutoff = m24.toISOString().slice(0, 10);
  const windowRows = db.exec(
    `SELECT state,
            SUM(CASE WHEN d >= ? THEN 1 ELSE 0 END) AS notices_now,
            COALESCE(SUM(CASE WHEN d >= ? AND num_affected > 0 THEN num_affected ELSE 0 END), 0) AS workers_now,
            SUM(CASE WHEN d >= ? AND d < ? THEN 1 ELSE 0 END) AS notices_before,
            COALESCE(SUM(CASE WHEN d >= ? AND d < ? AND num_affected > 0 THEN num_affected ELSE 0 END), 0) AS workers_before
       FROM (SELECT state, num_affected, COALESCE(received_date, effective_date) AS d FROM notices)
      GROUP BY state`,
    [m12Cutoff, m12Cutoff, m24Cutoff, m12Cutoff, m24Cutoff, m12Cutoff],
  )[0];
  const comparable = { states: 0, noticesNow: 0, workersNow: 0, noticesBefore: 0, workersBefore: 0 };
  for (const [, nNow, wNow, nBefore, wBefore] of windowRows?.values ?? []) {
    if (!nBefore) continue;
    comparable.states++;
    comparable.noticesNow += nNow;
    comparable.workersNow += wNow;
    comparable.noticesBefore += nBefore;
    comparable.workersBefore += wBefore;
  }
  // Companies rather than notices: one employer often files a notice per site (Kaiser filed eight in a day), so a
  // count of companies says how widespread layoffs are in a way a count of notices cannot. Same comparable states.
  const comparableStates = (windowRows?.values ?? []).filter((row) => row[3] > 0).map((row) => row[0]);
  const marks = comparableStates.map(() => "?").join(",") || "''";
  const companyCount = (from, to, states) =>
    db.exec(
      `SELECT COUNT(DISTINCT slug) FROM notices
        WHERE COALESCE(received_date, effective_date) >= ? AND COALESCE(received_date, effective_date) < ?
          ${states ? `AND state IN (${marks})` : ""}`,
      [from, to, ...(states ? comparableStates : [])],
    )[0].values[0][0];
  const farFuture = "9999-12-31";
  const companies12 = companyCount(m12Cutoff, farFuture, false);
  const companiesNow = companyCount(m12Cutoff, farFuture, true);
  const companiesBefore = companyCount(m24Cutoff, m12Cutoff, true);
  const change = (now_, before) => (before > 0 ? ((now_ - before) / before) * 100 : null);
  // The newest big layoff: the largest notice received in the past 30 days, which is the one readers have heard of.
  const d30 = new Date(now);
  d30.setUTCDate(d30.getUTCDate() - 30);
  const d30Cutoff = d30.toISOString().slice(0, 10);
  const recentRow = db.exec(
    `SELECT company, state, num_affected, COALESCE(received_date, effective_date) AS d FROM notices
      WHERE COALESCE(received_date, effective_date) >= ? AND num_affected > 0
      ORDER BY num_affected DESC, d DESC LIMIT 1`,
    [d30Cutoff],
  )[0]?.values[0];
  // Repeat filers: the employer with the most notices over the year, a sign of cuts spread across many sites.
  const filerRow = db.exec(
    `SELECT n.slug, COALESCE(c.name, MAX(n.company)), COUNT(*), COALESCE(SUM(n.num_affected), 0), COUNT(DISTINCT n.state)
       FROM notices n LEFT JOIN companies c ON c.slug = n.slug
      WHERE COALESCE(n.received_date, n.effective_date) >= ?
      GROUP BY n.slug ORDER BY COUNT(*) DESC, SUM(n.num_affected) DESC LIMIT 1`,
    [m12Cutoff],
  )[0]?.values[0];
  // Fastest-rising state against the year before, among states large enough that a percentage means something:
  // at least 2,000 workers in both windows, so one plant closing in a small state cannot top the list.
  const RISING_FLOOR = 2000;
  const rising = (windowRows?.values ?? [])
    .filter(([, , wNow, , wBefore]) => wNow >= RISING_FLOOR && wBefore >= RISING_FLOOR)
    .map(([state, , wNow, , wBefore]) => ({ state, workers: wNow, change: ((wNow - wBefore) / wBefore) * 100 }))
    .sort((a, b) => b.change - a.change)[0];
  const topState = Object.entries(stateStats).sort((a, b) => b[1].workers12mo - a[1].workers12mo)[0];
  const headline = {
    since: m12Cutoff,
    workers: totals["12m"],
    notices: Object.values(stateStats).reduce((sum, s) => sum + s.notices12mo, 0),
    workersChange: change(comparable.workersNow, comparable.workersBefore),
    noticesChange: change(comparable.noticesNow, comparable.noticesBefore),
    companies: companies12,
    companiesChange: change(companiesNow, companiesBefore),
    comparableStates: comparable.states,
    largest: overviewTopByRange["12m"][0] ?? null,
    topState: topState ? { state: topState[0], workers: topState[1].workers12mo } : null,
    recentLargest: recentRow ? { company: recentRow[0], state: recentRow[1], workers: recentRow[2], date: recentRow[3] } : null,
    topFiler: filerRow ? { slug: filerRow[0], company: filerRow[1], notices: filerRow[2], workers: filerRow[3], states: filerRow[4] } : null,
    risingState: rising ?? null,
  };

  const overview = {
    stats,
    headline,
    timeline: overviewTimeline,
    topLayoffs: overviewTopByRange,
    leaderboardTotals: totals,
    recent: overviewRecent,
    stateStats,
    mapWindow: { since: m12Cutoff, asOf: stats.generatedAt.slice(0, 10) },
    sectors,
    sectorsClassified: classified,
  };
  const overviewPath = join(DATA_DIR, "overview.json");
  writeFileSync(overviewPath, JSON.stringify(overview));

  // ── VACUUM to keep the file tight ────────────────────────────────────────
  db.run("VACUUM");

  const blob = db.export();
  const outPath = join(DATA_DIR, "layoffs.db");
  writeFileSync(outPath, Buffer.from(blob));

  // Report aggregate row counts so we can verify they're tiny.
  const aggCounts = db.exec(
    `SELECT 'timeline_monthly' AS t, COUNT(*) AS n FROM timeline_monthly
     UNION ALL SELECT 'timeline_yearly', COUNT(*) FROM timeline_yearly
     UNION ALL SELECT 'top_layoffs', COUNT(*) FROM top_layoffs`,
  )[0];

  console.log(`Built ${outPath}`);
  console.log(`  ${notices.length.toLocaleString()} notices`);
  console.log(`  ${companies.length.toLocaleString()} companies`);
  console.log(`  ${states.length} states`);
  for (const [t, n] of aggCounts.values) console.log(`  ${n} ${t} rows`);
  console.log(`  ${(blob.length / 1024).toFixed(1)} KB on disk`);

  db.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
