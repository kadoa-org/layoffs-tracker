// What search engines see: titles, descriptions and which company pages are worth indexing.
import { stateName } from "./states.js";

export const SITE = "https://www.kadoa.com/layoffs";
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 155;

export const plural = (n, word, many = `${word}s`) => `${Number(n).toLocaleString("en-US")} ${n === 1 ? word : many}`;
const noticeDate = (n) => n.received_date ?? n.effective_date;

const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/[\s,.(&-]+\S*$/, "")}…`);
/** The first wording that fits; the last one is cut when none does. */
const fit = (wordings, max) => wordings.find((text) => text.length <= max) ?? cut(wordings.at(-1), max);

/** Company pages people search for although the rule below would leave them out (Google Search Console). */
const SEARCHED = new Set(["altice", "premier"]);
const RECENT_YEARS = 3;
const LARGE_NOTICE = 250;

/**
 * A company page is indexed when it can answer "<company> layoffs": the employer belongs to a listed company, filed
 * more than once, filed in the past three years, or filed one large notice. The rest, one small old notice each, stay
 * reachable but are marked noindex and left out of the sitemap.
 */
export function isCompanyIndexed(slug, rows, asOf) {
  const since = `${Number(asOf.slice(0, 4)) - RECENT_YEARS}${asOf.slice(4, 10)}`;
  return (
    rows.length > 1 ||
    SEARCHED.has(slug) ||
    rows.some((n) => n.ticker || (n.num_affected ?? 0) >= LARGE_NOTICE || (noticeDate(n) ?? "") >= since)
  );
}

/** The figures a company page leads with: its newest filing year, that year's totals and all of them. */
export function companySummary(rows, asOf) {
  const today = asOf.slice(0, 10);
  const filed = rows.filter((n) => noticeDate(n) && noticeDate(n) <= today).sort((a, b) => (noticeDate(a) < noticeDate(b) ? 1 : -1));
  const latest = filed[0] ?? null;
  const year = latest ? noticeDate(latest).slice(0, 4) : null;
  const inYear = filed.filter((n) => noticeDate(n).startsWith(year));
  const workersOf = (list) => {
    const known = list.filter((n) => n.num_affected != null);
    return known.length ? known.reduce((sum, n) => sum + n.num_affected, 0) : null;
  };
  return {
    latest,
    year,
    firstYear: filed.length ? noticeDate(filed.at(-1)).slice(0, 4) : null,
    yearNotices: inYear.length,
    yearWorkers: workersOf(inYear),
    workers: workersOf(rows),
    withoutCount: rows.filter((n) => n.num_affected == null).length,
    states: [...new Set(rows.map((n) => n.state))],
  };
}

const affecting = (workers) => (workers == null ? "worker count not disclosed" : `${plural(workers, "worker")} affected`);

function companyMeta(employer, rows, asOf) {
  const name = employer.replace(/\s*[\u2013\u2014]\s*/g, " - ");
  const s = companySummary(rows, asOf);
  const where = s.states.length === 1 ? stateName(s.states[0]) : `${s.states.length} states`;
  const all = `${plural(rows.length, "WARN notice")}, ${affecting(s.workers)}`;
  return {
    title: fit(
      s.year
        ? [`${name} Layoffs ${s.year}: WARN Notices and Locations`, `${name} Layoffs ${s.year}: WARN Notices`, `${name} Layoffs ${s.year}`]
        : [`${name} Layoffs: WARN Notices and Locations`, `${name} Layoffs`],
      TITLE_MAX,
    ),
    description: fit(
      [
        ...(s.year && s.yearNotices < rows.length
          ? [`${name} layoffs: ${plural(s.yearNotices, "WARN notice")} in ${s.year}, ${affecting(s.yearWorkers)}. Since ${s.firstYear}: ${all} in ${where}.`]
          : []),
        `${name} layoffs${s.year ? ` in ${s.year}` : ""}: ${all} in ${where}. Dates, sites and sources.`,
        `${name}: ${all}.`,
        `${all} in ${where}. Dates, sites and sources of each layoff.`,
      ],
      DESCRIPTION_MAX,
    ),
  };
}

function stateMeta(state, asOf) {
  const name = stateName(state.state);
  const workers = state.workers == null ? "" : `, ${plural(state.workers, "worker")}`;
  return {
    title: fit([`${name} Layoffs ${asOf.slice(0, 4)}: WARN Notices by Company`, `${name} Layoffs ${asOf.slice(0, 4)}: WARN Notices`], TITLE_MAX),
    description: fit(
      [
        `${name} WARN notices: ${plural(state.notices, "layoff and closure filing")}${workers}, ${state.coverage}. By company, city and date, from the state's list.`,
        `${name} WARN notices: ${plural(state.notices, "filing")}${workers}, ${state.coverage}.`,
      ],
      DESCRIPTION_MAX,
    ),
  };
}

/** Titles and descriptions of the pages that are not about one company or state. */
const PAGES = {
  overview: {
    title: "US Layoffs Tracker: Every WARN Act Notice, Updated Daily",
    description: "Mass layoffs and plant closures from state WARN notices, by company, state and month. Updated daily, free to download.",
  },
  notices: {
    title: "All WARN Notices: Search US Layoffs by Company and State",
    description: "Search every WARN Act notice by company, state, size and filing date, and download the result as CSV.",
  },
  companies: {
    title: "Layoffs by Company: WARN Notices of US Employers",
    description: "Every US employer with a WARN notice, ranked by workers affected, with filing dates, sites and states.",
  },
  states: {
    title: "Layoffs by State: WARN Notices and Years Covered",
    description: "WARN notices and workers affected in each state, the years covered and the agency that publishes them.",
  },
  methodology: {
    title: "WARN Data Methodology and Coverage by State and Year",
    description: "What WARN notices miss, how duplicates and unknown counts are handled, coverage by state and year, and a monthly CSV.",
  },
  about: {
    title: "About the US Layoffs Tracker and Its WARN Data",
    description: "Where the layoff notices come from, how they are collected each day, and how to use or license the data.",
  },
  notfound: {
    title: "Page Not Found | US Layoffs Tracker",
    description: "This page does not exist. Search layoffs by company or state.",
  },
};

/** Title and description of a page, for the HTML the build writes and for a visitor moving between pages. */
export function pageMeta(route, data) {
  if (route.name === "company" && data?.company) return companyMeta(data.company.name, data.rows, data.asOf);
  if (route.name === "state" && data?.meta) return stateMeta(data.meta, data.asOf);
  if (route.name === "companies" && route.page > 1) {
    return {
      title: `Layoffs by Company, Page ${route.page}`,
      description: `US employers with WARN notices, page ${route.page}, ranked by workers affected, with filing dates, sites and states.`,
    };
  }
  return PAGES[route.name] ?? PAGES.notfound;
}
