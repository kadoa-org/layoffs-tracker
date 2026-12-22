import React, { useMemo } from "react";
import { DataTable } from "../kit";
import { companyPath, eventPill, fmtDate, fmtInt, Link, Pill, RowLinkNav, STATE_WARN_URL } from "../ui";
import { stateName } from "../states";

// data-kit DataTable over the notices dataset.
// Columns: Company / Type / State / City / Workers / Filed / Effective / Source.

function sortNotices(notices, sort) {
  const key = (sort || "").replace(/^-/, "");
  if (!key) return notices;
  const desc = (sort || "").startsWith("-");
  return [...notices].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    const aNull = av == null || av === "";
    const bNull = bv == null || bv === "";
    if (aNull && bNull) return 0;
    if (aNull) return 1;
    if (bNull) return -1;
    const cmp = key === "num_affected" ? av - bv : String(av).localeCompare(String(bv), undefined, { numeric: true });
    return desc ? -cmp : cmp;
  });
}

function SourceLink({ notice }) {
  const url = notice.source_url ?? STATE_WARN_URL[notice.state];
  if (!url) return <span style={{ color: "var(--dk-faint)" }}>--</span>;
  const label = notice.source_url ? "Notice document" : `${stateName(notice.state)} WARN list`;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title={label}
      aria-label={label}
      style={{ color: "var(--dk-muted)", display: "inline-flex" }}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  );
}

// A count the notice gives for the whole company is shown as such, since the state's own share is unknown.
function WorkerCount({ notice }) {
  if (notice.num_affected != null) return fmtInt(notice.num_affected);
  if (!notice.company_count) return <span style={{ color: "var(--dk-muted)" }}>Unknown</span>;
  return <span style={{ color: "var(--dk-muted)" }}>Unknown ({fmtInt(notice.company_count)} company-wide)</span>;
}

// `showCompany` is off on a company's own page, where a phone shows the filing date in its place.
export default function NoticesTable({ notices, sort, setSort, limit, sortable = true, compact = false, showCompany = true }) {
  const sorted = useMemo(() => (sortable ? sortNotices(notices, sort) : notices), [notices, sort, sortable]);
  const rows = limit ? sorted.slice(0, limit) : sorted;

  // DataTable sort contract: {key, dir} + onSort(key). Ours is a signed string.
  const key = (sort || "").replace(/^-/, "");
  const dir = (sort || "").startsWith("-") ? "desc" : "asc";
  const onSort = sortable ? (k) => setSort?.(sort === `-${k}` ? k : `-${k}`) : undefined;
  const kitSort = sortable && key ? { key, dir } : undefined;

  const columns = [
    {
      key: "company",
      header: "Company",
      sortable,
      clamp: true,
      width: "28%",
      render: (n) => (
        <RowLinkNav to={companyPath(n.company)}>
          <span style={{ display: "block", fontWeight: 500 }} className="truncate">
            {n.company}
          </span>
        </RowLinkNav>
      ),
    },
    {
      key: "event_type",
      header: "Type",
      sortable,
      hideBelow: "sm",
      render: (n) => {
        const known = ["closure","mass_layoff","relocation","amendment","extension"].includes(n.event_type);
        if (!known) return <span style={{ color: "var(--dk-faint)" }}>--</span>;
        const ep = eventPill(n.event_type);
        return <Pill tone={ep.tone}>{ep.label}</Pill>;
      },
    },
    {
      key: "state",
      header: "State",
      sortable,
      render: (n) => (
        <Link to={`/state/${n.state}`} onClick={(e) => e.stopPropagation()}>
          {n.state}
        </Link>
      ),
    },
    {
      key: "city",
      header: "City",
      sortable,
      hideBelow: "sm",
      render: (n) => <span style={{ color: "var(--dk-muted)" }}>{n.city ?? "--"}</span>,
    },
    { key: "num_affected", header: "Workers", align: "right", sortable, render: (n) => <WorkerCount notice={n} /> },
    {
      key: "received_date",
      header: "Filed",
      align: "right",
      sortable,
      hideBelow: showCompany ? "sm" : undefined,
      render: (n) => (
        <span style={{ color: "var(--dk-muted)", whiteSpace: "nowrap" }} title={n.amended_date ? `Amended ${fmtDate(n.amended_date)}` : undefined}>
          {fmtDate(n.received_date)}
        </span>
      ),
    },
    {
      key: "effective_date",
      header: "Effective",
      align: "right",
      sortable,
      hideBelow: "sm",
      render: (n) => (
        <span style={{ color: "var(--dk-muted)", whiteSpace: "nowrap" }}>{fmtDate(n.effective_date)}</span>
      ),
    },
    { key: "source", header: "Source", align: "right", hideBelow: "sm", render: (n) => <SourceLink notice={n} /> },
  ];

  const shown = showCompany ? columns : columns.filter((c) => c.key !== "company");
  const visible = compact
    ? columns.filter((c) => ["company", "state", "num_affected", "received_date"].includes(c.key))
    : shown;
  return (
    <DataTable
      columns={visible}
      rows={rows}
      rowKey={(n) => n.id}
      sort={kitSort}
      onSort={onSort}
      empty="No notices match."
    />
  );
}
