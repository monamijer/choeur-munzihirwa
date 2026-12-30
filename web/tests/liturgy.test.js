import assert from "node:assert/strict";
import test from "node:test";
import { colour, easter, readingsUrl, season } from "../src/ui/liturgy.js";

test("Easter dates", () => {
  assert.equal(easter(2027), Date.UTC(2027, 2, 28));
  assert.equal(easter(2028), Date.UTC(2028, 3, 16));
});

test("season boundaries", () => {
  const at = (y, m, d) => season(new Date(y, m - 1, d));
  assert.deepEqual([at(2026, 11, 28), at(2026, 11, 29), at(2026, 12, 24), at(2026, 12, 25)], ["ordinary", "advent", "advent", "christmas"]);
  assert.deepEqual([at(2027, 2, 9), at(2027, 2, 10), at(2027, 3, 28), at(2027, 5, 16), at(2027, 5, 17)], ["ordinary", "lent", "easter", "easter", "ordinary"]);
});

test("colour of the day", () => {
  const at = (y, m, d) => colour(new Date(y, m - 1, d));
  const expected = [
    [[2026, 11, 22], "white"], // Christ the King
    [[2026, 11, 29], "violet"], // First Sunday of Advent
    [[2026, 12, 8], "white"], // Immaculate Conception
    [[2026, 12, 13], "rose"], // Gaudete
    [[2026, 12, 25], "white"],
    [[2026, 12, 26], "red"], // Saint Stephen
    [[2026, 12, 30], "white"],
    [[2027, 1, 5], "white"],
    [[2027, 1, 20], "green"],
    [[2027, 2, 10], "violet"], // Ash Wednesday
    [[2027, 3, 7], "rose"], // Laetare
    [[2027, 3, 19], "white"], // Saint Joseph
    [[2027, 3, 21], "red"], // Palm Sunday
    [[2027, 3, 25], "white"], // Holy Thursday
    [[2027, 3, 26], "red"], // Good Friday
    [[2027, 3, 27], "violet"], // Holy Saturday
    [[2027, 3, 28], "white"], // Easter
    [[2027, 5, 16], "red"], // Pentecost
    [[2027, 5, 17], "green"],
    [[2027, 5, 23], "white"], // Trinity
    [[2027, 6, 29], "red"], // Peter and Paul
    [[2027, 7, 15], "green"],
    [[2027, 11, 1], "white"], // All Saints
    [[2027, 11, 2], "violet"], // All Souls
  ];
  for (const [[y, m, d], wanted] of expected) assert.equal(at(y, m, d), wanted, `${y}-${m}-${d}`);
});

test("link to the readings of the day", () => {
  assert.equal(readingsUrl(new Date(2026, 11, 30)), "https://www.aelf.org/2026-12-30/afrique/messe");
});
