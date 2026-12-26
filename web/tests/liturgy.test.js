import assert from "node:assert/strict";
import test from "node:test";
import { easter, season } from "../src/ui/liturgy.js";

test("Easter dates", () => {
  assert.equal(easter(2027), Date.UTC(2027, 2, 28));
  assert.equal(easter(2028), Date.UTC(2028, 3, 16));
});

test("season boundaries", () => {
  const at = (y, m, d) => season(new Date(y, m - 1, d));
  assert.deepEqual([at(2026, 11, 28), at(2026, 11, 29), at(2026, 12, 24), at(2026, 12, 25)], ["ordinary", "advent", "advent", "christmas"]);
  assert.deepEqual([at(2027, 2, 9), at(2027, 2, 10), at(2027, 3, 28), at(2027, 5, 16), at(2027, 5, 17)], ["ordinary", "lent", "easter", "easter", "ordinary"]);
});
