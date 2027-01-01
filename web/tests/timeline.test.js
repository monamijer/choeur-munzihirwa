import assert from "node:assert/strict";
import test from "node:test";
import { groupByYear, newestFirst, termLength } from "../src/core/timeline.js";

test("ceremonies are grouped by year, newest first", () => {
  const years = groupByYear([
    { date: "2025-03-02", count: 4 },
    { date: "2026-11-01", count: 6 },
    { date: "2026-02-15", count: 2 },
  ]);
  assert.deepEqual(years.map(({ year }) => year), ["2026", "2025"]);
  assert.deepEqual(years[0].groups.map(({ date }) => date), ["2026-11-01", "2026-02-15"]);
});

test("no ceremony gives no year", () => {
  assert.deepEqual(groupByYear([]), []);
});

test("a term counts whole years and months", () => {
  assert.deepEqual(termLength("2020-01-10", "2023-04-10"), { years: 3, months: 3 });
  assert.deepEqual(termLength("2020-01-10", "2023-04-09"), { years: 3, months: 2 });
});

test("a term of a few days lasts zero months", () => {
  assert.deepEqual(termLength("2026-12-20", "2026-12-28"), { years: 0, months: 0 });
});

test("a running term ends today", () => {
  assert.deepEqual(termLength("2025-01-01", null, new Date("2027-01-02T10:00:00Z")), { years: 2, months: 0 });
});

test("a future start never gives a negative length", () => {
  assert.deepEqual(termLength("2030-01-01", null, new Date("2027-01-02T10:00:00Z")), { years: 0, months: 0 });
});

test("presidents are sorted with the newest term first", () => {
  const sorted = newestFirst([{ started_on: "2018-01-01" }, { started_on: "2024-06-01" }]);
  assert.equal(sorted[0].started_on, "2024-06-01");
});
