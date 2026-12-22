import { expect, test } from "bun:test";
import { companySummary, isCompanyIndexed, pageMeta } from "../src/seo.js";

const notice = (fields) => ({ state: "OH", received_date: "2015-03-01", effective_date: null, num_affected: 80, ticker: null, ...fields });
const asOf = "2026-12-22";

test("one small old notice of an unlisted company is not indexed; any reason to search for it is enough", () => {
  expect(isCompanyIndexed("acme", [notice()], asOf)).toBe(false);
  expect(isCompanyIndexed("acme", [notice(), notice()], asOf)).toBe(true);
  expect(isCompanyIndexed("acme", [notice({ ticker: "ACM" })], asOf)).toBe(true);
  expect(isCompanyIndexed("acme", [notice({ num_affected: 250 })], asOf)).toBe(true);
  expect(isCompanyIndexed("acme", [notice({ received_date: "2023-12-22" })], asOf)).toBe(true);
  expect(isCompanyIndexed("altice", [notice()], asOf)).toBe(true);
});

test("a company title names the latest filing year and never a year to come", () => {
  const rows = [notice(), notice({ received_date: null, effective_date: "2027-02-01" }), notice({ received_date: "2026-05-01", num_affected: null })];
  expect(companySummary(rows, asOf).year).toBe("2026");
  expect(companySummary(rows, asOf).yearWorkers).toBeNull();
  const meta = pageMeta({ name: "company" }, { company: { name: "Acme" }, rows, asOf });
  expect(meta.title).toBe("Acme Layoffs 2026: WARN Notices and Locations");
  expect(meta.description).toContain("worker count not disclosed");
});

test("long names are cut to the limits", () => {
  const meta = pageMeta({ name: "company" }, { company: { name: "A Very Long Employer Name ".repeat(6).trim() }, rows: [notice()], asOf });
  expect(meta.title.length).toBeLessThanOrEqual(60);
  expect(meta.description.length).toBeLessThanOrEqual(155);
});
