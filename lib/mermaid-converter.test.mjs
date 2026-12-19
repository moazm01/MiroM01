import assert from "node:assert/strict";
import test from "node:test";

import { applyDslToState } from "./dsl/differ.mjs";
import { runElkAutoLayout } from "./layout/elk-layout.mjs";
import { isMermaidText, layersToMermaid, mermaidToMiroDsl } from "./mermaid-converter.mjs";

test("isMermaidText detects valid mermaid headers", () => {
  assert.equal(isMermaidText("flowchart LR\n  A --> B"), true);
  assert.equal(isMermaidText("mindmap\n  root((AI))"), true);
  assert.equal(isMermaidText("sequenceDiagram\n  A->>B: Hi"), true);
  assert.equal(isMermaidText("plain sticky note text"), false);
});

test("mermaidToMiroDsl and layersToMermaid round-trip flowcharts and mindmaps", async () => {
  const mermaid = `flowchart LR
  subgraph Core[Backend]
    A[Client] -->|HTTP| B{Auth?}
    B -->|Yes| C[(SQLite)]
  end`;

  const dsl = mermaidToMiroDsl(mermaid);
  assert.ok(dsl.includes("frame Core"));
  assert.ok(dsl.includes("shape B diamond"));
  assert.ok(dsl.includes("shape C cylinder"));

  const applied = await applyDslToState({}, [], dsl, {
    mode: "create",
    layoutFn: runElkAutoLayout,
  });

  const exported = layersToMermaid(applied.layers, applied.layerIds);
  assert.ok(exported.startsWith("flowchart LR"));
  assert.ok(exported.includes('B{"Auth?"}'));
  assert.ok(exported.includes('C[("SQLite")]'));
  assert.ok(exported.includes("A -->|HTTP| B"));

  const mmMermaid = `mindmap\n  root((Study))\n    Algorithms\n      Graphs`;
  const mmDsl = mermaidToMiroDsl(mmMermaid);
  const mmApplied = await applyDslToState({}, [], mmDsl, {
    mode: "create",
    layoutFn: runElkAutoLayout,
  });
  const mmExported = layersToMermaid(mmApplied.layers, mmApplied.layerIds);
  assert.ok(mmExported.startsWith("mindmap"));
  assert.ok(mmExported.includes("root((Study))"));
  assert.ok(mmExported.includes("Graphs"));
});
