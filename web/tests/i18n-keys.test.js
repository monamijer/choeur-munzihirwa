import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const fr = JSON.parse(readFileSync(new URL("../src/locales/fr.json", import.meta.url)));

test("connection messages avoid technical words", () => {
  for (const key of ["offline", "backOnline"]) assert.ok(!/serveur|server|seva/i.test(fr[key]), key);
});

test("the attendance tab is named Présences, not Appel", () => {
  assert.equal(fr.tab_attendance, "Présences");
});
