import { useEffect, useMemo, useState } from "react";
import {
  Card,
  fmtInt,
  fmtWorkers,
  Link,
  SortHeader,
  TABLE_HEADER_CLS,
  TABLE_ZEBRA_CLS,
} from "../ui";
import { COMPANIES_PER_PAGE, companiesPath, loadCompanies } from "../companyDirectory";
import { useNavigate } from "../router";
import NotFoundPage from "./NotFoundPage";

const COLS = "grid gap-3 px-4 grid-cols-[1fr_76px_80px] sm:grid-cols-[52px_1fr_90px_90px_120px]";

const SORT_KEYS = new Set(["name", "-name", "notices", "-notices", "workers", "-workers", "last_filed", "-last_filed"]);

export default function CompaniesPage({ data, page, filters = {} }) {
  const navigate = useNavigate();
  const sort = SORT_KEYS.has(filters.sort) ? filters.sort : "-workers";
  const search = filters.q ?? "";
  const term = search.trim();
  // The page carries its own 300 rows. Searching or sorting needs every company, so only then is the whole list loaded.
  const needsAll = term !== "" || sort !== "-workers";
  const [directory, setDirectory] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (needsAll) loadCompanies().then(setDirectory, setError);
  }, [needsAll]);
  const filtered = useMemo(() => {
    if (!needsAll || !directory) return null;
    const rows = term ? directory.filter((company) => company.name.toLowerCase().includes(term.toLowerCase())) : directory;
    if (sort === "-workers") return rows;
    const field = sort.replace(/^-/, "");
    const direction = sort.startsWith("-") ? -1 : 1;
    // Unknown values go last in either direction.
    return [...rows].sort((a, b) => {
      if (a[field] == null || b[field] == null) return (a[field] == null) - (b[field] == null);
      return (a[field] < b[field] ? -direction : a[field] > b[field] ? direction : 0) || (a.slug < b.slug ? -1 : 1);
    });
  }, [directory, needsAll, term, sort]);
  const loading = needsAll && !filtered;
  const total = filtered?.length ?? data.total;
  const pageCount = Math.max(1, Math.ceil(total / COMPANIES_PER_PAGE));
  const offset = (page - 1) * COMPANIES_PER_PAGE;
  const rows = filtered ? filtered.slice(offset, offset + COMPANIES_PER_PAGE) : data.rows;

  const pathFor = (nextPage, nextSort = sort, nextSearch = search) => {
    const params = new URLSearchParams();
    if (nextSort !== "-workers") params.set("sort", nextSort);
    if (nextSearch) params.set("q", nextSearch);
    return companiesPath(nextPage) + (params.size ? `?${params}` : "");
  };

  const setSort = (nextSort) => navigate(pathFor(1, nextSort), { replace: true });

  if (page > pageCount) return <NotFoundPage />;

  return (
    <div className="dk-container page">
      <header className="dk-section-head page-intro">
        <div>
          <h1 className="dk-h1">{page === 1 ? "Layoffs by company" : `Layoffs by company, page ${page}`}</h1>
          <p className="dk-hint" role="status">{error ? "Could not load the company list." : loading ? "Loading all companies…" : total ? `${fmtInt(offset + 1)} to ${fmtInt(offset + rows.length)} of ${fmtInt(total)}` : "No companies found"}</p>
        </div>
      </header>
      <input
        type="text"
        value={search}
        onChange={(e) => navigate(pathFor(1, sort, e.target.value), { replace: true })}
        aria-label="Search companies"
        placeholder="Search companies..."
        className="h-10 px-3 mb-4 text-body-s border border-stroke rounded-md bg-panel min-w-[260px] focus:outline-none focus:border-accent placeholder:text-ink_faint"
      />
      <Card className="overflow-hidden">
        <div className={`${COLS} ${TABLE_HEADER_CLS} h-9 items-center border-b border-stroke`}>
          <span className="hidden sm:block text-right">#</span>
          <SortHeader label="Company" sortKey="name" sort={sort} setSort={setSort} />
          <SortHeader label="Notices" sortKey="notices" sort={sort} setSort={setSort} align="right" />
          <SortHeader label="Workers" sortKey="workers" sort={sort} setSort={setSort} align="right" />
          <span className="hidden sm:block">
            <SortHeader label="Latest filing" sortKey="last_filed" sort={sort} setSort={setSort} align="right" />
          </span>
        </div>
        <div className={`text-body-s ${TABLE_ZEBRA_CLS}`}>
          {rows.map((c, i) => (
            <Link
              key={c.slug}
              to={`/company/${c.slug}`}
              className={`${COLS} h-11 sm:h-10 items-center hover:bg-hover border-b border-stroke_soft last:border-b-0 no-underline hover:no-underline text-ink`}
            >
              <span className="hidden sm:block text-right text-body-s text-ink_faint tabular-nums">{offset + i + 1}</span>
              <span className="truncate">{c.name}</span>
              <span className="text-right tabular-nums">{fmtInt(c.notices)}</span>
              <span className="text-right tabular-nums">{fmtWorkers(c.workers)}</span>
              <span className="hidden sm:block text-right tabular-nums text-ink_muted">{c.last_filed ?? "Unknown"}</span>
            </Link>
          ))}
        </div>
      </Card>
      <nav aria-label="Company pages" className="flex gap-4 items-center mt-4">
        {page > 1 && <Link to={pathFor(page - 1)} rel="prev">Previous</Link>}
        <span>Page {fmtInt(page)} of {fmtInt(pageCount)}</span>
        {page < pageCount && <Link to={pathFor(page + 1)} rel="next">Next</Link>}
      </nav>
    </div>
  );
}
