import assert from "node:assert/strict";
import test from "node:test";

import { applyDslToState } from "../dsl/differ.mjs";
import { parseDsl } from "../dsl/parser.mjs";
import { runElkAutoLayout } from "../layout/elk-layout.mjs";
import { BUILTIN_BLUEPRINTS } from "./builtin.mjs";

test("all 10 builtin persona blueprints parse cleanly and lay out without warnings", async () => {
  assert.equal(BUILTIN_BLUEPRINTS.length, 10);
  for (const bp of BUILTIN_BLUEPRINTS) {
    const parsed = parseDsl(bp.dslContent);
    assert.equal(
      parsed.warnings.length,
      0,
      `Blueprint ${bp.id} produced warnings: ${parsed.warnings.join("; ")}`,
    );
    const applied = await applyDslToState({}, [], parsed, {
      mode: "create",
      layoutFn: runElkAutoLayout,
    });
    assert.ok(applied.layerIds.length > 0, `Blueprint ${bp.id} created no layers`);
  }
});
