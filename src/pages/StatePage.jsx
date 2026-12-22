import React, { useState } from "react";
import NoticesTable from "../components/NoticesTable";
import { DataTable } from "../kit";
import { plural } from "../seo";
import { stateName } from "../states";
import { Card, DownloadCsvLink, fmtDate, fmtInt, fmtWorkers, Link, SectionHeader, StatGrid } from "../ui";

export default function StatePage({ data }) {
  const { meta, rows, years, companies } = data;
  const [sort, setSort] = useState("-received_date");
  const name = stateName(meta.state);
  const isPartial = meta.notices > rows.length;

  return (
    <div className="dk-container page">
      <div className="page-intro">
        <p className="text-body-s text-ink_muted mb-2">
          <Link to="/states" className="no-underline hover:underline">States</Link> /
        </p>
        <h1 className="dk-h1" style={{ marginBottom: 2 }}>{name} layoffs</h1>
        <p className="mt-3 max-w-[720px]">
          {plural(meta.notices, "WARN notice")} from {plural(meta.companies, "company", "companies")}, {meta.coverage}, as published by{" "}
          {meta.source_url ? <a className="dk-link" href={meta.source_url}>{meta.agency}</a> : meta.agency}.
          {meta.without_count > 0 && ` ${plural(meta.without_count, "notice")} ${meta.without_count === 1 ? "gives" : "give"} no worker count for the state.`}
        </p>
      </div>
      <Card className="mb-[50px] overflow-hidden">
        <StatGrid
          items={[
            { label: "Notices", value: fmtInt(meta.notices) },
            { label: "Workers affected", value: fmtWorkers(meta.workers) },
            { label: "Companies", value: fmtInt(meta.companies) },
            { label: "Latest filing", value: fmtDate(meta.last_filed) },
          ]}
        />
      </Card>
      <SectionHeader
        title={isPartial ? `Latest ${fmtInt(rows.length)} notices` : "All notices"}
        right={<DownloadCsvLink href={`/data/states/${meta.state}.csv`} count={meta.notices} />}
      />
      <NoticesTable notices={rows} sort={sort} setSort={setSort} sortable={!isPartial} />
      {isPartial && <p className="mt-3"><Link to={`/notices?state=${meta.state}`}>Search all {fmtInt(meta.notices)} {name} notices</Link></p>}
      <div className="grid gap-8 md:grid-cols-2 mt-[50px]">
        <div>
          <SectionHeader title="Companies with the most workers affected" />
          <DataTable
            rows={companies}
            rowKey={(c) => c.slug}
            columns={[
              { key: "name", header: "Company", clamp: true, width: "56%", render: (c) => <Link to={`/company/${c.slug}`}>{c.name}</Link> },
              { key: "notices", header: "Notices", align: "right", render: (c) => fmtInt(c.notices) },
              { key: "workers", header: "Workers", align: "right", render: (c) => fmtWorkers(c.workers) },
            ]}
          />
        </div>
        <div>
          <SectionHeader title="By year" />
          <DataTable
            rows={years}
            rowKey={(y) => y.year}
            columns={[
              { key: "year", header: "Year", render: (y) => y.year },
              { key: "notices", header: "Notices", align: "right", render: (y) => fmtInt(y.notices) },
              { key: "workers", header: "Workers", align: "right", render: (y) => fmtWorkers(y.workers) },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
