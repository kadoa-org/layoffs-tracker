// Checks the built site: run after the build. Pages agree with the exported data and with each other.
import assert from "node:assert/strict";
import fs from "node:fs";
import { companySlug } from "../src/slug.js";

const dist = new URL("../dist/", import.meta.url);
const file = (name) => fs.readFileSync(new URL(name, dist), "utf8");
const page = (route) => file(`layoffs/${route ? `${route}/` : ""}index.html`);
const seed = (html) => JSON.parse(html.match(/<script id="page-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const data = (name) => JSON.parse(fs.readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
const unescape = (text) => text.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
const title = (html) => unescape(html.match(/<title>(.*?)<\/title>/)[1]);
const description = (html) => unescape(html.match(/<meta\s+name="description"\s+content="([^"]*)"/)[1]);
const isNoindex = (html) => html.includes('<meta name="robots" content="noindex, follow"');

const notices = data("notices.json");
const companies = data("companies.json");
const states = data("states.json");
const sitemap = new Set([...file("layoffs/sitemap.xml").matchAll(/<loc>https:\/\/www\.kadoa\.com\/layoffs([^<]*)<\/loc>/g)].map((m) => m[1]));

// Every page: length limits, analytics, and in the sitemap exactly when it may be indexed.
const routes = ["", "notices", "states", "methodology", "about", "companies", "companies/2", ...states.map((s) => `state/${s.state}`), ...companies.filter((c) => c.slug !== "unknown").map((c) => `company/${c.slug}`)];
const titles = new Map();
for (const route of routes) {
  const html = page(route);
  assert(title(html).length <= 60, `title of ${route}: ${title(html)}`);
  assert(description(html).length <= 155, `description of ${route}: ${description(html)}`);
  assert(html.includes('src="/layoffs/visit.js"'), `${route} loads visit.js`);
  assert(html.includes('property="og:image"'), `${route} has a preview image`);
  if (route !== "companies/2") assert.equal(sitemap.has(route && `/${route}`), !isNoindex(html), `${route}: sitemap and robots tag disagree`);
  if (!isNoindex(html)) titles.set(title(html), [...(titles.get(title(html)) ?? []), route]);
}

// A company has one number everywhere: list, directory, page and notices.
const totals = new Map();
for (const n of notices) {
  assert.equal(n.slug, companySlug(n.company) || "unknown");
  const t = totals.get(n.slug) ?? { notices: 0, workers: null };
  t.notices++;
  if (n.num_affected != null) t.workers = (t.workers ?? 0) + n.num_affected;
  totals.set(n.slug, t);
}
for (const c of companies) assert.deepEqual({ notices: c.notices, workers: c.workers }, totals.get(c.slug), `totals of ${c.slug}`);
const boeing = seed(page("company/boeing")).data;
assert.equal(boeing.rows.length, totals.get("boeing").notices);
assert.equal(boeing.company.workers, totals.get("boeing").workers);

// An employer that disclosed no count shows unknown, never 0.
const undisclosed = companies.find((c) => c.workers == null && c.slug !== "unknown");
const undisclosedPage = page(`company/${undisclosed.slug}`);
assert.match(undisclosedPage, /Unknown/);
assert(!/\b0 workers/.test(undisclosedPage));

// State pages carry the state's totals and link a file with every notice.
for (const s of states) {
  const html = page(`state/${s.state}`);
  assert.equal(seed(html).data.meta.notices, s.notices);
  assert(html.includes(`/layoffs/data/states/${s.state}.csv`));
  const records = file(`layoffs/data/states/${s.state}.csv`).replace(/"(?:[^"]|"")*"/g, "x").split("\r\n").length - 1;
  assert.equal(records, s.notices, `${s.state}.csv has every notice`);
  assert(page("states").includes(`/layoffs/state/${s.state}`));
}

// Unnamed employers have no company page, and nothing links to one.
assert(!fs.existsSync(new URL("layoffs/company/unknown", dist)));
assert(!/href="\/layoffs\/company\/(?:unknown)?"/.test(page("state/TN")));

// Our own copy; employer names and quotes from the states keep their punctuation.
for (const route of ["about", "methodology", "states"]) assert(!page(route).includes("—"), `${route} has an em dash`);

const missing = file("404.html");
assert.match(missing, /Page not found/);
assert(isNoindex(missing));
assert.match(page("companies/2"), /rel="prev"/);
assert.match(page("companies/2"), /rel="next"/);

const shared = [...titles].filter(([, list]) => list.length > 1);
console.log(`site checks passed: ${routes.length} pages, ${sitemap.size} in the sitemap, ${shared.length} titles used more than once`);
for (const [text, list] of shared.slice(0, 5)) console.log(`  ${text}: ${list.join(", ")}`);
