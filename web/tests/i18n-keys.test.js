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

test("the privacy notice names no hosting provider", () => {
  for (const language of ["fr", "en", "sw"]) {
    const texts = JSON.parse(readFileSync(new URL(`../src/locales/${language}.json`, import.meta.url)));
    for (const [key, value] of Object.entries(texts)) {
      if (key.startsWith("privacy")) assert.ok(!/pythonanywhere/i.test(value), `${language}.${key}`);
    }
  }
});
