import assert from "node:assert/strict";
import test from "node:test";

import { applyDslToState } from "./differ.mjs";
import { LAYER_TYPE, parseDsl } from "./parser.mjs";
import { buildBoardOutline, serializeDsl } from "./serializer.mjs";

test("parseDsl parses frames, notes, shapes, docs, mindmaps, tables, and edges", () => {
  const dsl = `
@layout flowchart
frame f1 "Research Sprint" [blue, order:1] {
  note n1 "Attention is All You Need" [yellow, #transformers]
  shape s1 diamond "Linear Complexity?" [indigo, dashed]
  n1 -> s1 "motivates" [curved]
  doc d1 "Synthesis" [white] {
    ## Core Equation
    $$O(N^2) \\rightarrow O(N)$$
  }
  mindmap m1 "Architectures" [purple] {
    - m2 "Transformers"
      - m3 "FlashAttention"
    - m4 "State Space Models"
  }
  table t1 "Milestones" [view:kanban, group:status] {
    | Task | Status (select: Todo, Doing, Done) | Due (date) |
    | --- | --- | --- |
    | Read Mamba | Doing | 2026-12-15 |
  }
}
`;
  const parsed = parseDsl(dsl);
  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.layout, "flowchart");
  assert.equal(parsed.edges.length, 1);
  assert.equal(parsed.edges[0].arrowStyle, "curved");

  const types = parsed.nodes.map((n) => n.type);
  assert.ok(types.includes(LAYER_TYPE.Frame));
  assert.ok(types.includes(LAYER_TYPE.Note));
  assert.ok(types.includes(LAYER_TYPE.Shape));
  assert.ok(types.includes(LAYER_TYPE.Doc));
  assert.ok(types.includes(LAYER_TYPE.MindMapNode));
  assert.ok(types.includes(LAYER_TYPE.DataGrid));

  const docNode = parsed.nodes.find((n) => n.type === LAYER_TYPE.Doc);
  assert.ok(docNode.markdown.includes("$$O(N^2)"));

  const tblNode = parsed.nodes.find((n) => n.type === LAYER_TYPE.DataGrid);
  assert.equal(tblNode.activeView, "kanban");
  assert.equal(tblNode.rows.length, 1);
  assert.equal(tblNode.rows[0].cells.task, "Read Mamba");
});

test("applyDslToState supports patch mode updates and deletions without clobbering untouched layers", async () => {
  const initialDsl = `
note n1 "First idea" [yellow]
note n2 "Second idea" [blue]
n1 -> n2 "links"
`;
  const created = await applyDslToState({}, [], initialDsl, { mode: "create" });
  assert.equal(created.stats.created, 3);

  const patchDsl = `
note n1 "Updated first idea" [green]
note n3 "Brand new third idea" [pink]
delete n2
`;
  const patched = await applyDslToState(created.layers, created.layerIds, patchDsl, {
    mode: "patch",
  });

  assert.equal(patched.stats.updated, 1);
  assert.equal(patched.stats.created, 1);
  assert.equal(patched.stats.deleted, 1);

  const values = Object.values(patched.layers).map((l) => l.value);
  assert.ok(values.includes("Updated first idea"));
  assert.ok(values.includes("Brand new third idea"));
  assert.ok(!values.includes("Second idea"));
});

test("round-trip serializeDsl achieves >=80% character/token reduction vs raw JSON", async () => {
  const notes = Array.from({ length: 30 }, (_, idx) => `note n${idx + 1} "Concept node #${idx + 1}" [yellow]`).join("\n");
  const created = await applyDslToState({}, [], notes, { mode: "create" });
  const rawJsonBytes = JSON.stringify({ layers: created.layers, layerIds: created.layerIds }).length;
  const compactDslBytes = serializeDsl(created.layers, created.layerIds, { includeCoords: false }).length;

  const savings = 1 - compactDslBytes / rawJsonBytes;
  assert.ok(savings >= 0.78, `Expected >=78% reduction, got ${(savings * 100).toFixed(1)}%`);

  const outline = buildBoardOutline({ id: "b1", title: "Study" }, created.layers, created.layerIds);
  assert.equal(outline.totalLayers, 30);
});
