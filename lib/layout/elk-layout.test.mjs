import assert from "node:assert/strict";
import test from "node:test";

import { applyDslToState } from "../dsl/differ.mjs";
import { LAYER_TYPE } from "../dsl/parser.mjs";
import { runElkAutoLayout } from "./elk-layout.mjs";

function boxesOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

test("runElkAutoLayout produces non-overlapping nodes inside framed flowchart and mindmap", async () => {
  const dsl = `
@layout flowchart
frame f1 "System Design" [blue] {
  shape s1 roundedRect "Client" [blue]
  shape s2 diamond "Cache Hit?" [yellow]
  shape s3 cylinder "SQLite DB" [green]
  s1 -> s2 "query"
  s2 -> s3 "miss"
}
mindmap m1 "Topics" [purple] {
  - m2 "Algorithms"
    - m3 "DP"
    - m4 "Graphs"
  - m5 "Systems"
}
`;

  const result = await applyDslToState({}, [], dsl, {
    mode: "create",
    layoutFn: runElkAutoLayout,
  });

  const nodes = Object.values(result.layers).filter(
    (l) => l.type !== LAYER_TYPE.Frame && l.type !== LAYER_TYPE.Arrow,
  );
  assert.equal(nodes.length, 8);

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      assert.equal(
        boxesOverlap(nodes[i], nodes[j]),
        false,
        `Nodes ${nodes[i].shortId} and ${nodes[j].shortId} overlapped`,
      );
    }
  }

  const frame = Object.values(result.layers).find((l) => l.type === LAYER_TYPE.Frame);
  assert.ok(frame);
  const frameNodes = nodes.filter((n) => n.frameId);
  for (const fn of frameNodes) {
    assert.ok(fn.x >= frame.x);
    assert.ok(fn.y >= frame.y);
    assert.ok(fn.x + fn.width <= frame.x + frame.width);
    assert.ok(fn.y + fn.height <= frame.y + frame.height);
  }
});
