import React from "react";
import { NOTICE_COLUMNS } from "../csv";
import { DataTable } from "../kit";
import { MONTHLY_COLUMNS, RULES } from "../methodology";
import { stateName } from "../states";
import { DownloadCsvLink, fmtDate, fmtInt, Link, SectionHeader } from "../ui";

function CoverageTable({ states, years }) {
  const counts = new Map(years.map((y) => [`${y.state}|${y.year}`, y]));
  const first = Math.min(...years.map((y) => y.year));
  const last = Math.max(...years.map((y) => y.year));
  const columns = Array.from({ length: last - first + 1 }, (_, i) => last - i);
  return (
    <div className="dk-table-wrap">
      <table className="dk-table coverage-table">
        <thead>
          <tr>
            <th scope="col">State</th>
            {columns.map((year) => <th key={year} scope="col" className="dk-num">{year}</th>)}
          </tr>
        </thead>
        <tbody>
          {states.map(({ state }) => (
            <tr key={state}>
              <th scope="row"><Link to={`/state/${state}`}>{stateName(state)}</Link></th>
              {columns.map((year) => {
                const cell = counts.get(`${state}|${year}`);
                return <td key={year} className={`dk-num${cell ? "" : " is-empty"}`}>{cell ? fmtInt(cell.notices) : ""}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ColumnList = ({ columns }) => (
  <DataTable
    rows={columns}
    rowKey={([name]) => name}
    columns={[
      { key: "name", header: "Column", width: "34%", render: ([name]) => <code>{name}</code> },
      { key: "meaning", header: "Meaning", render: ([, meaning]) => meaning },
    ]}
  />
);

export default function MethodologyPage({ data }) {
  const { states, years, asOf } = data;
  return (
    <div className="dk-container page">
      <div className="page-intro">
        <h1 className="dk-h1">Methodology and coverage</h1>
        <p className="mt-3 max-w-[720px]">How WARN notices become this dataset, what they leave out, and which years each state covers.</p>
      </div>
      {RULES.map((rule) => (
        <section key={rule.id} id={rule.id} className="mb-8 max-w-[720px]">
          <h2 className="dk-heading__title mb-2">{rule.title}</h2>
          {rule.body.map((text) => <p key={text} className="mb-3">{text}</p>)}
        </section>
      ))}
      <section id="coverage" className="page-section">
        <SectionHeader
          title="Notices by state and year"
          subtitle="By filing date, or by layoff date where a state prints no filing date. An empty cell means no notices are on file, not that none were filed."
          date={`Up to ${fmtDate(asOf)}`}
        />
        <p className="mb-3 max-w-[720px]">
          Known gaps: New York and Pennsylvania start in 2023 and Michigan in 2025, although these states had notices in earlier years. National totals before 2023 are therefore too low. In Hawaii, several hotels filed again in 2020 when they extended a furlough, so some workers there are counted twice.
        </p>
        <CoverageTable states={states} years={years} />
      </section>
      <section id="monthly" className="page-section">
        <SectionHeader
          title="Monthly index"
          subtitle="Notices and workers for every month and state, one row each. Months without a notice have no row."
          right={<DownloadCsvLink href="/data/monthly.csv" />}
        />
        <ColumnList columns={MONTHLY_COLUMNS} />
      </section>
      <section id="columns" className="page-section">
        <SectionHeader title="Columns of the notices downloads" subtitle="The same columns in every CSV of notices, company, state or search result." />
        <ColumnList columns={NOTICE_COLUMNS.map(([, name, meaning]) => [name, meaning])} />
      </section>
    </div>
  );
}
