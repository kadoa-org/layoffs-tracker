// The columns of every notices download, in order. Shared by the state files the build writes and by the browser.
export const NOTICE_COLUMNS = [
  ["company", "company", "Employer as named on the notice"],
  ["ticker", "ticker", "US stock ticker of the employer or of the company that owns it today; blank when none is known"],
  ["parent", "parent", "Name of that listed company"],
  ["state", "state", "State that published the notice"],
  ["city", "city", "City of the affected site"],
  ["county", "county", "County of the affected site"],
  ["num_affected", "workers_affected", "Workers named in the notice; blank when not disclosed"],
  ["event_type", "type", "closure, mass_layoff, relocation or amendment"],
  ["received_date", "filed_date", "Day the state received the notice"],
  ["effective_date", "effective_date", "First layoff date"],
  ["first_seen", "first_seen", "Day this tracker first held the notice; blank for notices collected as history"],
  ["source_url", "source_url", "Document or page of the notice, when the state has one"],
];

// RFC 4180: quote anything with a comma, quote or newline and double the quotes inside.
function cell(value) {
  if (value == null) return "";
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function noticesToCsv(rows) {
  const lines = rows.map((row) => NOTICE_COLUMNS.map(([key]) => cell(row[key])).join(","));
  return [NOTICE_COLUMNS.map(([, header]) => header).join(","), ...lines].join("\r\n");
}
