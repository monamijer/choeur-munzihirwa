import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const load = (code) => JSON.parse(readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url)));

test("every language has exactly the French keys, all filled", () => {
  const keys = Object.keys(load("fr")).sort();
  for (const code of ["en", "sw"]) {
    assert.deepEqual(Object.keys(load(code)).sort(), keys, code);
    assert.ok(Object.values(load(code)).every((value) => value.trim()), code);
  }
});
