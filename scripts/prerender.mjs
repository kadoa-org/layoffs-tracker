// Writes every page as static HTML with its data, title, description and structured data, then the per-state CSV
// files, the sitemap, robots.txt and the 404 page.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import initSqlJs from "sql.js";
import { createServer } from "vite";
import { COMPANIES_PER_PAGE, companiesPath, readCompanyDirectory } from "../src/companyDirectory.js";
import { noticesToCsv } from "../src/csv.js";
import { isCompanyIndexed, SITE } from "../src/seo.js";
import { stateName } from "../src/states.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(ROOT, "dist");
const DIST = path.join(OUTPUT, "layoffs"); // the site lives under /layoffs/
const DATA = path.join(ROOT, "public", "data");
const PREFIX = "/layoffs";
const PAGE_BYTES_MAX = 2_000_000;

const loadJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), "utf8"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const notices = loadJson("notices.json");
const states = loadJson("states.json");
const overview = loadJson("overview.json");
const exportDay = loadJson("stats.json").generatedAt.slice(0, 10);

/** The day the data on a page last changed: its newest notice, amendment or addition, never later than the export. */
function lastChange(rows) {
  let newest = null;
  for (const n of rows) {
    for (const day of [n.first_seen, n.amended_date, n.received_date]) {
      if (day && day <= exportDay && (!newest || day > newest)) newest = day;
    }
  }
  return newest;
}

const groupBy = (rows, key) => {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[key])) groups.set(row[key], []);
    groups.get(row[key]).push(row);
  }
  return groups;
};
const bySlug = groupBy(notices, "slug");
const byState = groupBy(notices, "state");

const breadcrumbs = (crumbs) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE}${item}` })),
});

function datasetSchema(name, description, url, csv) {
  // Google rejects a Dataset whose description is shorter than 50 characters.
  if (description.length < 50) throw new Error(`Dataset description for ${url} is too short: ${description}`);
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name,
    description,
    url: `${SITE}${url}`,
    creator: { "@type": "Organization", name: "Kadoa", url: "https://www.kadoa.com" },
    license: "https://creativecommons.org/licenses/by/4.0/",
    ...(csv ? { distribution: { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${SITE}${csv}` } } : {}),
  };
}

const SQL = await initSqlJs();
const db = new SQL.Database(fs.readFileSync(path.join(DATA, "layoffs.db")));
const companies = readCompanyDirectory(db);

/** Every page: its path, whether search engines should index it, the day its data changed and its structured data. */
function listPages() {
  const newest = lastChange(notices);
  const pages = [
    { path: "", indexed: true, lastmod: newest, schemas: [datasetSchema("US WARN Act layoff notices", "WARN Act notices of layoffs and plant closures from US state labor departments, by month and state.", "", "/data/monthly.csv")] },
    { path: "/notices", indexed: true, lastmod: newest },
    { path: "/states", indexed: true, lastmod: newest },
    { path: "/methodology", indexed: true, lastmod: newest },
    { path: "/about", indexed: true },
  ];
  const directoryPages = Math.max(1, Math.ceil(companies.length / COMPANIES_PER_PAGE));
  for (let p = 1; p <= directoryPages; p++) {
    // Later pages only lead crawlers to the company pages.
    pages.push({ path: companiesPath(p), indexed: p === 1, lastmod: newest });
  }
  for (const { state } of states) {
    const name = stateName(state);
    const url = `/state/${state}`;
    pages.push({
      path: url,
      indexed: true,
      lastmod: lastChange(byState.get(state)),
      schemas: [
        datasetSchema(`${name} WARN Act layoff notices`, `WARN Act notices of layoffs and plant closures published by the state of ${name}, updated daily.`, url, `/data/states/${state}.csv`),
        breadcrumbs([["Home", ""], ["States", "/states"], [name, url]]),
      ],
    });
  }
  for (const { slug, name } of companies) {
    const rows = bySlug.get(slug);
    const url = `/company/${slug}`;
    pages.push({
      path: url,
      indexed: isCompanyIndexed(slug, rows, exportDay),
      lastmod: lastChange(rows),
      schemas: [breadcrumbs([["Home", ""], ["Companies", "/companies"], [name, url]])],
    });
  }
  return pages;
}

// Replacements are functions, since a "$1" in a company name would otherwise be read as a group reference.
const setAttribute = (html, tag, value) => {
  const pattern = new RegExp(`(<(?:meta|link)\\s+${tag}\\s+(?:content|href)=")[^"]*(")`);
  if (!pattern.test(html)) throw new Error(`index.html has no ${tag}`);
  return html.replace(pattern, (_match, before, after) => `${before}${esc(value)}${after}`);
};

const server = await createServer({ configFile: false, root: ROOT, base: `${PREFIX}/`, esbuild: { jsx: "automatic" }, server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, logLevel: "error" });
const { renderPage, parseRoute, readPageData, pageMeta } = await server.ssrLoadModule("/src/renderPage.jsx");
const template = fs.readFileSync(path.join(DIST, "index.html"), "utf8");

function renderHtml(page) {
  const pathname = PREFIX + page.path;
  const route = parseRoute(pathname, "");
  const data = route.name === "overview" ? overview : readPageData(db, route);
  const { title, description } = pageMeta(route, data);
  let html = template.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`);
  for (const tag of ['name="description"', 'property="og:description"', 'name="twitter:description"']) html = setAttribute(html, tag, description);
  for (const tag of ['property="og:title"', 'name="twitter:title"']) html = setAttribute(html, tag, title);
  for (const tag of ['rel="canonical"', 'property="og:url"']) html = setAttribute(html, tag, SITE + page.path);
  const head = [
    page.indexed ? "" : '<meta name="robots" content="noindex, follow" />',
    ...(page.schemas ?? []).map((schema) => `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`),
  ].join("");
  const initialPage = { pathname, route, data };
  const payload = JSON.stringify(initialPage).replace(/</g, "\\u003c");
  html = html
    .replace("</head>", () => `${head}</head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${renderPage(initialPage)}</div><script id="page-data" type="application/json">${payload}</script>`);
  if (Buffer.byteLength(html) > PAGE_BYTES_MAX) throw new Error(`${pathname} is ${Buffer.byteLength(html)} bytes, more than ${PAGE_BYTES_MAX}`);
  return html;
}

const pages = listPages();
for (const page of pages) {
  const dir = path.join(DIST, page.path.slice(1));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), renderHtml(page));
}
// Vercel answers every address without a file with this page and status 404.
fs.writeFileSync(path.join(OUTPUT, "404.html"), renderHtml({ path: "/404", indexed: false }));
db.close();
await server.close();

fs.mkdirSync(path.join(DIST, "data", "states"), { recursive: true });
const newestFirst = (a, b) => (b.received_date ?? b.effective_date ?? "").localeCompare(a.received_date ?? a.effective_date ?? "");
for (const [state, rows] of byState) fs.writeFileSync(path.join(DIST, "data", "states", `${state}.csv`), noticesToCsv([...rows].sort(newestFirst)));

const indexed = pages.filter((page) => page.indexed);
fs.writeFileSync(
  path.join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexed.map((page) => `<url><loc>${SITE}${page.path}</loc>${page.lastmod ? `<lastmod>${page.lastmod}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`,
);
fs.writeFileSync(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`prerendered ${pages.length} pages, ${indexed.length} of them in the sitemap`);
