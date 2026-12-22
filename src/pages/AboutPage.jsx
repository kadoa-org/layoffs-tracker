import React from "react";
import { AboutPage as KitAboutPage } from "../kit";
import { RULES } from "../methodology";
import { withBase } from "../router";

const REPO = "https://github.com/kadoa-org/layoffs-tracker";

export default function AboutPage() {
  return (
    <div className="dk-container">
      <KitAboutPage
        dataset="layoffs"
        lede="Every US layoff notice filed under the federal WARN Act, collected from state labor departments into one table."
        sources={[
          { name: "State labor departments", href: withBase("/states"), what: "WARN notices from each state's official list" },
          { name: "Internet Archive", href: "https://web.archive.org/", what: "Copies of official lists that states took offline" },
          { name: "Big Local News warn-scraper", href: "https://github.com/biglocalnews/warn-scraper", what: "Open-source code that read some states' official lists" },
          { name: "NAICS", href: "https://www.census.gov/naics/", what: "Sector names for the sector chart" },
        ]}
        steps={[
          { title: "Monitor", text: "Kadoa checks state labor department sites for new WARN notices every day." },
          { title: "Extract", text: "It pulls each notice from spreadsheets, web pages and PDFs." },
          { title: "Normalize", text: "Names, dates and notice types are put in one format, and duplicates and amendments merged." },
          { title: "Link", text: "Every notice links to its document or to the state's WARN page." },
        ]}
        methods={[
          { ...RULES[0], sources: [["Methodology and coverage by state and year", withBase("/methodology")]] },
        ]}
        corrections={
          <>
            Found an error? <a href={`${REPO}/issues`}>Open an issue on GitHub</a>.
          </>
        }
      />
    </div>
  );
}
