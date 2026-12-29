import React, { useEffect, useState } from "react";
import Leaderboard from "../components/Leaderboard";
import MonthlyTimeline from "../components/MonthlyTimeline";
import NoticesTable from "../components/NoticesTable";
import SectorChart from "../components/SectorChart";
import { ChangeTag } from "../kit";
import { stateName } from "../states";
import { useNavigate } from "../router";
import { SummaryFigures, TopicSection } from "../TopicCards";
import { companyPath, fmtDate, fmtInt } from "../ui";

// The map ships ~50KB gz of d3-geo + US geometry. Code-split it so the landing
// paints from the 7KB overview.json first and the map streams in after.
function MapLoader(props) {
  const [Map, setMap] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let active = true;
    import("../components/LayoffsMap").then(module => { if (active) setMap(() => module.default); }).catch(error => { console.error("Layoffs map load failed", error); if (active) setError(error); });
    return () => { active = false; };
  }, []);
  return Map ? <Map {...props} /> : <div className="border border-stroke bg-muted h-[520px] p-4" aria-busy={!error}><p role={error ? "alert" : "status"}>{error ? "Could not load the map." : "Loading map…"}</p></div>;
}

// The Overview page is the Reddit landing experience. It deliberately doesn't
// touch sql.js: we fetch a small pre-aggregated JSON (~7 KB gzipped) instead,
// so the first paint costs ~80 KB on the wire and ~4 MB JS heap. SQLite is
// loaded only when the user navigates to a deeper page.
function useOverview(initialData) {
  const [data, setData] = useState(initialData ?? null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (initialData) return;
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}data/overview.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`overview.json: ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [initialData]);
  return { data, error };
}

export default function OverviewPage({ pendingContent, initialData }) {
  const navigate = useNavigate();
  const { data, error } = useOverview(initialData);

  if (error || !data) return pendingContent(error);

  const { stats, timeline, topLayoffs, leaderboardTotals, recent, stateStats, mapWindow, sectors, sectorsClassified } =
    data;
  const h = data.headline;

  return (
    <div className="page">
      <section className="dk-container">
        <div className="page-lede">
          <h1 className="dk-h1">US Layoffs Tracker</h1>
          <p>
            Every US layoff disclosed under the WARN Act since {stats.earliestYear}, from the notices companies send to state labor departments.
          </p>
        </div>
      </section>

      {/* The changes compare like with like, only states that already reported a year earlier, so a newly added state
          never reads as a rise. */}
      {h && (
        <div className="dk-container">
          <SummaryFigures
            items={[
              { label: "Workers affected", value: fmtInt(h.workers), detail: <><ChangeTag value={h.workersChange} size="small" /> on the year before</> },
              h.recentLargest && { label: "Largest layoff, 30 days", value: h.recentLargest.company, to: companyPath(h.recentLargest.company), detail: `${fmtInt(h.recentLargest.workers)} workers, ${stateName(h.recentLargest.state)}` },
              h.topFiler && { label: "Most notices", value: h.topFiler.company, to: companyPath(h.topFiler.company), detail: `${fmtInt(h.topFiler.notices)} notices in ${h.topFiler.states} ${h.topFiler.states === 1 ? "state" : "states"}` },
              h.risingState && { label: "Largest rise", value: stateName(h.risingState.state), to: `/state/${h.risingState.state}`, detail: <><ChangeTag value={h.risingState.change} size="small" /> to {fmtInt(h.risingState.workers)} workers</> },
            ]}
            note={`The 12 months to ${fmtDate(stats.generatedAt.slice(0, 10))}, unless stated. Changes compare the ${h.comparableStates} states that reported in both years.`}
          />
        </div>
      )}

      <section className="dk-container">
        <MapLoader stateStats={stateStats} window={mapWindow} />
      </section>

      <section className="dk-container topic-gap">
        <MonthlyTimeline timeline={timeline} asOf={stats.generatedAt} />
      </section>

      <div className="dk-container">
        <TopicSection title="Latest notices" to="/notices">
        {/* Preview is a fixed 15-row slice; in-place sorting wouldn't help.
            Make the headers feel interactive by deep-linking to /notices
            with the requested sort applied. */}
        <NoticesTable compact
          notices={recent}
          sort={null}
          setSort={(key) => navigate(`/notices?sort=${encodeURIComponent(key)}`)}
        />
        </TopicSection>

        <TopicSection title="Biggest layoffs" to="/notices?sort=-num_affected">
        <Leaderboard asOf={stats.generatedAt} topLayoffs={topLayoffs} totals={leaderboardTotals} limit={10} />
        </TopicSection>
      </div>

      {sectors && sectors.length > 0 && (
        <section className="dk-container topic-gap">
          <SectorChart sectors={sectors} classified={sectorsClassified} />
        </section>
      )}
    </div>
  );
}
