import assert from "node:assert/strict";
import test from "node:test";

import { applyDslToState } from "./dsl/differ.mjs";
import { boardToMarkdown } from "./export-markdown.mjs";

test("boardToMarkdown exports ordered frames, docs with KaTeX, mind maps, and GFM tables", async () => {
  const dsl = `
frame f2 "2. Evaluation" [green, order:2] {
  table t1 "Metrics" {
    | Model | Latency |
    | --- | --- |
    | Local SQLite | 4ms |
  }
}
frame f1 "1. Theory" [blue, order:1] {
  doc d1 "Core Proof" {
    Complexity is $O(N \\log N)$.
  }
  mindmap m1 "Topics" {
    - m2 "Graphs"
      - m3 "Dijkstra"
  }
}
`;
  const state = await applyDslToState({}, [], dsl, { mode: "create" });
  const md = boardToMarkdown("CS Study Vault", state.layers, state.layerIds);

  assert.ok(md.startsWith("# CS Study Vault"));
  const theoryIdx = md.indexOf("## 1. 1. Theory");
  const evalIdx = md.indexOf("## 2. 2. Evaluation");
  assert.ok(theoryIdx !== -1 && evalIdx !== -1 && theoryIdx < evalIdx);
  assert.ok(md.includes("$O(N \\log N)$"));
  assert.ok(md.includes("- Graphs"));
  assert.ok(md.includes("  - Dijkstra"));
  assert.ok(md.includes("| Local SQLite | 4ms |"));
});
