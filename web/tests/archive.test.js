import assert from "node:assert/strict";
import test from "node:test";
import { isOld } from "../src/core/archive.js";

const now = new Date("2027-01-31T12:00:00Z").getTime();

test("a message of 29 days is still recent", () => {
  assert.equal(isOld("2027-01-02T12:00:00Z", now), false);
});

test("a message of exactly 30 days is still recent", () => {
  assert.equal(isOld("2027-01-01T12:00:00Z", now), false);
});

test("a message of 31 days is archived", () => {
  assert.equal(isOld("2026-12-31T12:00:00Z", now), true);
});
