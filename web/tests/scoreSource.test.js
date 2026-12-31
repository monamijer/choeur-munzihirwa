import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreHost } from "../src/core/scoreSource.js";

test("keeps the site name without www", () => {
  assert.equal(scoreHost("https://www.cpdl.org/wiki/index.php/Ave_verum"), "cpdl.org");
  assert.equal(scoreHost("https://imslp.org/wiki/x.pdf"), "imslp.org");
});

test("returns nothing for an unreadable address", () => {
  assert.equal(scoreHost(""), "");
  assert.equal(scoreHost("not a link"), "");
});
