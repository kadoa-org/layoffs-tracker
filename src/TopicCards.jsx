import React from "react";
import { Link } from "./ui";

/** A front page section. The heading links to the page with everything on the subject; `desc` defines a measure. */
export function TopicSection({ title, to, desc, children }) {
  return (
    <section className="topic-section">
      <h2>{to ? <Link to={to}>{title}</Link> : title}</h2>
      {desc && <p className="topic-section__desc">{desc}</p>}
      {children}
    </section>
  );
}

/** The page's main figures in one row under the introduction. Every label says what its figure is, so the row needs no
 *  heading; `note` below it gives the dates and what the changes compare. */
export function SummaryFigures({ items, note }) {
  return (
    <div className="summary">
      <dl className="summary__row">
        {items.filter(Boolean).map((item) => (
          <div key={item.label} className="summary__item">
            <dt>{item.label}</dt>
            <dd className="summary__value">{item.to ? <Link to={item.to}>{item.value}</Link> : item.value}</dd>
            <dd className="summary__detail">{item.detail}</dd>
          </div>
        ))}
      </dl>
      <p className="summary__note">{note}</p>
    </div>
  );
}
