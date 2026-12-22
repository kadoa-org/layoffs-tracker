import React, { useMemo, useState } from "react";
import NoticesTable from "../components/NoticesTable";
import { DataTable } from "../kit";
import { companySummary, plural } from "../seo";
import { stateName } from "../states";
import { Card, DownloadCsvButton, downloadCsv, fmtDate, fmtInt, fmtWorkers, Link, noticesToCsv, SectionHeader, StatGrid } from "../ui";

const workersText = (workers) => (workers == null ? "with no worker count disclosed" : `covering ${plural(workers, "worker")}`);

// Totals of the notices grouped by one key, largest group value first.
function groupRows(rows, keyOf) {
  const groups = new Map();
  for (const n of rows) {
    const key = keyOf(n);
    const group = groups.get(key) ?? { key, notices: 0, workers: null };
    group.notices++;
    if (n.num_affected != null) group.workers = (group.workers ?? 0) + n.num_affected;
    groups.set(key, group);
  }
  return [...groups.values()];
}

function Breakdown({ title, header, rows, render }) {
  return (
    <div>
      <SectionHeader title={title} />
      <DataTable
        rows={rows}
        rowKey={(r) => r.key}
        columns={[
          { key: "key", header, render: (r) => render(r.key) },
          { key: "notices", header: "Notices", align: "right", render: (r) => fmtInt(r.notices) },
          { key: "workers", header: "Workers", align: "right", render: (r) => fmtWorkers(r.workers) },
        ]}
      />
    </div>
  );
}

export default function CompanyPage({ data }) {
  const { company, rows, related, asOf } = data;
  const [sort, setSort] = useState("-received_date");
  const summary = useMemo(() => companySummary(rows, asOf), [rows, asOf]);
  const years = useMemo(
    () => groupRows(rows, (n) => (n.received_date ?? n.effective_date)?.slice(0, 4) ?? "Unknown").sort((a, b) => (a.key < b.key ? 1 : -1)),
    [rows],
  );
  const states = useMemo(
    () => groupRows(rows, (n) => n.state).sort((a, b) => (b.workers ?? 0) - (a.workers ?? 0) || b.notices - a.notices),
    [rows],
  );
  const { name } = company;
  const { latest, year } = summary;

  return (
    <div className="dk-container page">
      <div className="page-intro">
        <p className="text-body-s text-ink_muted mb-2">
          <Link to="/companies" className="no-underline hover:underline">Companies</Link> /
        </p>
        <h1 className="dk-h1" style={{ marginBottom: 2 }}>{name} layoffs</h1>
        {company.ticker && (
          <p className="text-body-s text-ink_muted mt-1">
            {company.parent === name ? `Stock ticker ${company.ticker}` : `Part of ${company.parent} (${company.ticker})`}
          </p>
        )}
        {latest && (
          <p className="mt-3 max-w-[720px]">
            {name} filed {plural(summary.yearNotices, "WARN notice")} in {year}, {workersText(summary.yearWorkers)}. The latest, dated{" "}
            {fmtDate(latest.received_date ?? latest.effective_date)}, is for {latest.city ? `${latest.city}, ` : ""}
            <Link to={`/state/${latest.state}`}>{stateName(latest.state)}</Link>
            {latest.num_affected != null && ` and names ${plural(latest.num_affected, "worker")}`}.
          </p>
        )}
      </div>
      <Card className="mb-[50px] overflow-hidden">
        <StatGrid
          items={[
            { label: "Notices", value: fmtInt(rows.length) },
            {
              label: "Workers affected",
              value: fmtWorkers(summary.workers),
              sub: summary.withoutCount && summary.workers != null ? `${plural(summary.withoutCount, "notice")} without a count` : undefined,
            },
            { label: "States", value: fmtInt(summary.states.length) },
            { label: "Latest notice", value: latest ? fmtDate(latest.received_date ?? latest.effective_date) : "Unknown" },
          ]}
        />
      </Card>
      <SectionHeader
        title="All notices"
        right={<DownloadCsvButton count={rows.length} onClick={() => downloadCsv(`us-layoffs-warn-${company.slug}.csv`, noticesToCsv(rows))} />}
      />
      <NoticesTable notices={rows} sort={sort} setSort={setSort} showCompany={false} />
      {rows.length > 1 && (
        <div className="grid gap-8 md:grid-cols-2 mt-[50px]">
          <Breakdown title="By year" header="Year" rows={years} render={(key) => key} />
          <Breakdown title="By state" header="State" rows={states} render={(key) => <Link to={`/state/${key}`}>{stateName(key)}</Link>} />
        </div>
      )}
      {related.length > 0 && (
        <section className="mt-[50px]">
          <SectionHeader title={`Other names of ${company.parent}`} subtitle="Employers with their own notices that belong to the same listed company today." />
          <ul className="dk-list">
            {related.map((r) => (
              <li key={r.slug}><Link to={`/company/${r.slug}`}>{r.name}</Link>, {plural(r.notices, "notice")}</li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-body-s text-ink_muted mt-8">
        WARN notices cover large layoffs and closures only, so this is not every job cut. <Link to="/methodology">How the data is made</Link>
      </p>
    </div>
  );
}
