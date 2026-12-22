import { expect, test } from "bun:test";
import initSqlJs from "sql.js";
import { readCompanyDirectory } from "../src/companyDirectory.js";

const SQL = await initSqlJs();

test("companies rank by workers, unknown counts last, unnamed employers left out", () => {
  const db = new SQL.Database();
  db.run("CREATE TABLE companies (slug TEXT, name TEXT, ticker TEXT, notices INTEGER, workers INTEGER, last_filed TEXT)");
  for (const row of [
    ["silent", "Silent", null, 9, null, null],
    ["alpha", "Alpha", null, 1, 10, null],
    ["largest", "Largest", "LRG", 1, 20, "2026-01-01"],
    ["beta", "Beta", null, 2, 10, null],
    ["unknown", ".", null, 3, 900, null],
  ]) db.run("INSERT INTO companies VALUES (?,?,?,?,?,?)", row);
  expect(readCompanyDirectory(db).map((c) => c.slug)).toEqual(["largest", "beta", "alpha", "silent"]);
});
