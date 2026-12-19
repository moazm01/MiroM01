import assert from "node:assert/strict";
import test from "node:test";

import {
  computeAlignmentPatches,
  computeDistributionPatches,
  computeSnapTranslation,
  expandSelectionByGroups,
  isLayerInViewport,
} from "./canvas-arrange.mjs";

const sampleLayers = {
  a: { x: 100, y: 50, width: 100, height: 60 },
  b: { x: 250, y: 120, width: 80, height: 100 },
  c: { x: 400, y: 200, width: 120, height: 80 },
  d: { x: 0, y: 0, width: 50, height: 50, locked: true },
};

test("computeAlignmentPatches ignores locked layers and requires >=2 unlocked", () => {
  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a"], "left"), {});
  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a", "d"], "left"), {});

  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a", "b", "c"], "left"), {
    a: { x: 100 },
    b: { x: 100 },
    c: { x: 100 },
  });

  // Combined bbox x: [100..520], centerX = 310
  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a", "b", "c"], "center"), {
    a: { x: 260 },
    b: { x: 270 },
    c: { x: 250 },
  });

  // Combined bbox x: [100..520], right = 520
  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a", "b", "c"], "right"), {
    a: { x: 420 },
    b: { x: 440 },
    c: { x: 400 },
  });

  // Combined bbox y: [50..280], middle = 165
  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a", "b", "c"], "top"), {
    a: { y: 50 },
    b: { y: 50 },
    c: { y: 50 },
  });
  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a", "b", "c"], "middle"), {
    a: { y: 135 },
    b: { y: 115 },
    c: { y: 125 },
  });
  assert.deepEqual(computeAlignmentPatches(sampleLayers, ["a", "b", "c"], "bottom"), {
    a: { y: 220 },
    b: { y: 180 },
    c: { y: 200 },
  });
});

test("computeDistributionPatches distributes inner layers evenly", () => {
  assert.deepEqual(
    computeDistributionPatches(sampleLayers, ["a", "b"], "horizontal"),
    {},
  );
  assert.deepEqual(
    computeDistributionPatches(sampleLayers, ["a", "b", "d"], "horizontal"),
    {},
  );

  // Horizontal span [100..520] = 420, sizes = 100 + 80 + 120 = 300, gap = 60
  // b.x = 100 + 100 + 60 = 260
  assert.deepEqual(
    computeDistributionPatches(sampleLayers, ["a", "b", "c"], "horizontal"),
    { b: { x: 260 } },
  );

  // Vertical span [50..280] = 230, sizes = 60 + 100 + 80 = 240, gap = -5
  // b.y = 50 + 60 + (-5) = 105
  assert.deepEqual(
    computeDistributionPatches(sampleLayers, ["a", "b", "c"], "vertical"),
    { b: { y: 105 } },
  );
});

test("computeSnapTranslation snaps within threshold and emits guides", () => {
  const moving = [{ x: 100, y: 100, width: 100, height: 100 }];
  const candidates = [{ x: 250, y: 100, width: 100, height: 100 }];

  // Moving left shifted by +147 -> 247, within 6px of candidate left 250 -> snap +3
  // Moving top shifted by +2 -> 102, within 6px of candidate top 100 -> snap -2
  const snapped = computeSnapTranslation(moving, candidates, 147, 2, 6);
  assert.equal(snapped.dx, 150);
  assert.equal(snapped.dy, 0);
  assert.equal(snapped.guides.length, 2);
  assert.equal(snapped.guides[0].orientation, "vertical");
  assert.equal(snapped.guides[0].position, 250);
  assert.equal(snapped.guides[1].orientation, "horizontal");
  assert.equal(snapped.guides[1].position, 100);

  // Outside threshold -> raw delta, no guides
  const free = computeSnapTranslation(moving, candidates, 20, 40, 6);
  assert.equal(free.dx, 20);
  assert.equal(free.dy, 40);
  assert.deepEqual(free.guides, []);
});

test("expandSelectionByGroups expands all group members without duplicates", () => {
  const grouped = {
    a: { x: 0, y: 0, width: 10, height: 10, groupId: "g1" },
    b: { x: 20, y: 0, width: 10, height: 10, groupId: "g1" },
    c: { x: 40, y: 0, width: 10, height: 10, groupId: "g2" },
    d: { x: 60, y: 0, width: 10, height: 10 },
  };

  assert.deepEqual(expandSelectionByGroups(grouped, ["a"]).sort(), ["a", "b"]);
  assert.deepEqual(expandSelectionByGroups(grouped, ["a", "c"]).sort(), ["a", "b", "c"]);
  assert.deepEqual(expandSelectionByGroups(grouped, ["d"]), ["d"]);
  assert.deepEqual(expandSelectionByGroups(grouped, []), []);
});

test("isLayerInViewport checks AABB overlap accurately", () => {
  const view = { minX: 0, minY: 0, maxX: 500, maxY: 400 };
  assert.equal(isLayerInViewport({ x: 100, y: 100, width: 50, height: 50 }, view), true);
  assert.equal(isLayerInViewport({ x: -50, y: 0, width: 50, height: 50 }, view), true); // touching edge
  assert.equal(isLayerInViewport({ x: -51, y: 0, width: 50, height: 50 }, view), false);
  assert.equal(isLayerInViewport({ x: 501, y: 100, width: 50, height: 50 }, view), false);
  assert.equal(isLayerInViewport({ x: 100, y: 401, width: 50, height: 50 }, view), false);
  assert.equal(isLayerInViewport({ x: 100, y: -60, width: 50, height: 50 }, view), false);
});
