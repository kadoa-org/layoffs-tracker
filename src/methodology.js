// The rules behind the data, in the order the methodology page shows them. The About page shows the first one.
export const RULES = [
  {
    id: "limits",
    title: "What WARN notices miss",
    body: [
      "The WARN Act requires employers with 100 or more employees to give 60 days' notice of plant closings and mass layoffs: a closing that costs 50 or more jobs at one site, or a layoff of 500 or more, or of 50 to 499 if they are a third of the site's workers. Some states ask for notices of smaller cuts.",
      "Small or spread-out cuts, buyouts and attrition need no notice, so these figures are a floor and not a count of all job losses.",
      "States post notices on their own schedule, some only monthly, so the latest weeks are incomplete. Arkansas keeps notices confidential, and Mississippi, New Hampshire, Wyoming and Puerto Rico publish no usable list.",
      "History goes back further in some states than in others. A national total for an early year covers only the states in the table below and must not be compared with a recent one. The changes at the top of the overview compare the past 12 months with the 12 before, only for states that reported in both.",
    ],
  },
  {
    id: "sources",
    title: "Where notices come from",
    body: [
      "Every notice comes from a state's own list: its web page, spreadsheet, PDF or yearly archive. For years a state no longer publishes, the copy of the official list in the Internet Archive is used, and the notice links to that copy. No other tracker's data is included.",
      "Each state and period has one source, so two lists of the same notices are never added together.",
    ],
  },
  {
    id: "duplicates",
    title: "Duplicates and amendments",
    body: [
      "Two entries are the same notice when state, employer, site, layoff date and worker count agree. One is kept, under the first filing date. Below 10 workers, the filing dates must also be at most 14 days apart. Without a layoff date or a worker count, the filing dates must be equal.",
      "A notice for several sites stays one entry per site.",
      "An amendment updates the original notice, which keeps its filing date. A higher count replaces the original count. A lower count does so only when the amendment says the number changed, because most later letters cover only part of the first layoff.",
      "New York posts a notice again in full with every change, so the newest version counts.",
      "A withdrawn notice is removed. Further layoffs announced later count as a new notice.",
    ],
  },
  {
    id: "counts",
    title: "Worker counts",
    body: [
      "Workers is the number in the notice. The final number can differ. A range counts at its lower end.",
      "A missing count, or a printed 0, is shown as unknown. Totals leave it out and say how many notices have no count.",
      "Some notices give the number for the whole company. Where the state's share is printed, that is used. Where it is not, the state's count is unknown and the company figure is shown next to the notice.",
    ],
  },
  {
    id: "dates",
    title: "Dates",
    body: [
      "Charts and totals by period use the day the state received the notice. Where a state prints only the layoff date, such as older notices from Georgia and California, that date is used.",
      "First seen is the day this tracker first held a notice. It is empty for notices collected as history.",
    ],
  },
  {
    id: "companies",
    title: "Companies and stock tickers",
    body: [
      "A company page groups notices whose employer names are the same apart from capitals, punctuation and legal forms such as Inc. or LLC.",
      "A ticker is shown when the name is exactly that of a US-listed company, of a subsidiary in its annual report, or of a name checked by hand. It names the owner today, which may not have owned the business when the notice was filed. Many subsidiaries have no ticker here.",
    ],
  },
  {
    id: "types",
    title: "Notice types and sectors",
    body: [
      "Closure, mass layoff and relocation follow the state's wording. Sectors come from the industry on the notice, mapped to NAICS sectors. Many states report no industry, and their notices are left out of the sector chart.",
    ],
  },
];

export const MONTHLY_COLUMNS = [
  ["month", "Month of the filing date, or of the layoff date where a state prints no filing date (YYYY-MM)"],
  ["state", "Two-letter state code"],
  ["notices", "Notices in that month"],
  ["workers", "Workers named in them; blank when no notice gives a count"],
  ["notices_without_count", "Notices whose worker count is unknown; workers leaves them out"],
];
