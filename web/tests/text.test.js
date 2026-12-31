import assert from "node:assert/strict";
import test from "node:test";
import { matches } from "../src/ui/text.js";

test("search ignores accents, capitals and word order", () => {
  assert.ok(matches("careme seigneur", "Carême", "Seigneur, prends pitié"));
  assert.ok(matches("COEUR", "Élevons nos cœurs"));
  assert.ok(matches("", "Gloria"));
  assert.ok(!matches("gloria messe", "Gloria"));
});
