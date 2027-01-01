import assert from "node:assert/strict";
import test from "node:test";
import { centered, clampOffset, coverScale, zoomAround } from "../src/core/reframe.js";

const frame = { width: 240, height: 388 };
const wide = { width: 1200, height: 800 };

test("the picture covers the frame at the smallest zoom", () => {
  const scale = coverScale(wide, frame);
  assert.ok(wide.width * scale >= frame.width);
  assert.equal(Math.round(wide.height * scale), frame.height);
});

test("the picture cannot leave a gap at any edge", () => {
  const scale = coverScale(wide, frame);
  const far = clampOffset({ x: 500, y: 500 }, wide, frame, scale);
  assert.deepEqual(far, { x: 0, y: 0 });
  const near = clampOffset({ x: -99999, y: -99999 }, wide, frame, scale);
  assert.equal(near.x, frame.width - wide.width * scale);
  assert.equal(near.y, 0);
});

test("a first view is centred", () => {
  const scale = coverScale(wide, frame);
  const offset = centered(wide, frame, scale);
  assert.equal(offset.x, (frame.width - wide.width * scale) / 2);
});

test("zooming keeps the middle of the frame on the same point", () => {
  const scale = coverScale(wide, frame);
  const offset = centered(wide, frame, scale);
  const before = (frame.width / 2 - offset.x) / scale;
  const bigger = zoomAround(offset, wide, frame, scale, scale * 2);
  const after = (frame.width / 2 - bigger.x) / (scale * 2);
  assert.ok(Math.abs(before - after) < 0.01);
});
