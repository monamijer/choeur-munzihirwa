import assert from "node:assert/strict";
import test from "node:test";
import { isSameChoice, periodChoices, periodQuery } from "../src/core/period.js";

test("with one year there are two choices", () => {
  assert.deepEqual(periodChoices([2027]), [
    { period: "month", year: 2027 },
    { period: "year", year: 2027 },
  ]);
});

test("earlier years follow, the newest first", () => {
  const choices = periodChoices([2027, 2028, 2029]);
  assert.deepEqual(
    choices.map((choice) => `${choice.period}:${choice.year}`),
    ["month:2029", "year:2029", "year:2028", "year:2027"],
  );
});

test("the query names the month or the year", () => {
  assert.equal(periodQuery({ period: "month", year: 2027 }), "period=month");
  assert.equal(periodQuery({ period: "year", year: 2028 }), "period=year&year=2028");
});

test("the month ignores the year when comparing", () => {
  assert.ok(isSameChoice({ period: "month", year: 2027 }, { period: "month", year: 2028 }));
  assert.ok(!isSameChoice({ period: "year", year: 2027 }, { period: "year", year: 2028 }));
  assert.ok(!isSameChoice({ period: "month", year: 2027 }, { period: "year", year: 2027 }));
});
