import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("miro-mcp exposes all 7 tools over stdio and manipulates a live local board", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "miro-mcp-test-"));
  const backendPort = 3194;
  const backend = spawn("node", ["--no-warnings", "server/local-backend.mjs"], {
    env: {
      ...process.env,
      MIRO_BACKEND_PORT: String(backendPort),
      MIRO_DATA_DIR: tmpDir,
    },
    stdio: "ignore",
  });

  // Wait for backend readiness
  const backendUrl = `http://127.0.0.1:${backendPort}`;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${backendUrl}/healthz`);
      if (r.ok) break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  const createRes = await fetch(`${backendUrl}/api/boards`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId: "ws_default", title: "MCP Integration Board" }),
  });
  const { id: boardId } = await createRes.json();

  const transport = new StdioClientTransport({
    command: "node",
    args: ["--no-warnings", "mcp/miro-mcp.mjs"],
    env: { ...process.env, MIRO_BACKEND_URL: backendUrl },
  });
  const client = new Client({ name: "miro-mcp-test-client", version: "1.0.0" });

  try {
    await client.connect(transport);

    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "miro_apply_dsl",
      "miro_board_outline",
      "miro_delete_items",
      "miro_get_dsl_guide",
      "miro_import_mermaid",
      "miro_read_dsl",
      "miro_search_boards",
    ]);

    const guide = await client.callTool({
      name: "miro_get_dsl_guide",
      arguments: { format: "overview" },
    });
    assert.ok(guide.content[0].text.includes("MiroM01-DSL"));

    const applied = await client.callTool({
      name: "miro_apply_dsl",
      arguments: {
        boardId,
        mode: "create",
        dsl: `@layout flowchart\nframe f1 "Study Plan" [blue] {\n  note n1 "Read Chapter 4" [yellow]\n  note n2 "Solve Proofs" [green]\n  n1 -> n2 "then"\n}`,
      },
    });
    const appliedJson = JSON.parse(applied.content[0].text);
    assert.equal(appliedJson.stats.created, 4);

    const outline = await client.callTool({
      name: "miro_board_outline",
      arguments: { boardId },
    });
    const outlineJson = JSON.parse(outline.content[0].text);
    assert.equal(outlineJson.frames.length, 1);
    assert.equal(outlineJson.totalLayers, 4);

    const readDsl = await client.callTool({
      name: "miro_read_dsl",
      arguments: { boardId, frameId: "f1" },
    });
    assert.ok(readDsl.content[0].text.includes('note n1 "Read Chapter 4"'));

    const mermaidRes = await client.callTool({
      name: "miro_import_mermaid",
      arguments: {
        boardId,
        frameTitle: "Mermaid Flow",
        mermaidCode: `flowchart LR\n  A[Prompt] --> B{Auto Layout}\n  B --> C[(SQLite)]`,
      },
    });
    const mermaidJson = JSON.parse(mermaidRes.content[0].text);
    assert.ok(mermaidJson.stats.created >= 5);

    const search = await client.callTool({
      name: "miro_search_boards",
      arguments: { query: "Proofs" },
    });
    const searchJson = JSON.parse(search.content[0].text);
    assert.equal(searchJson.results.length, 1);

    const deleted = await client.callTool({
      name: "miro_delete_items",
      arguments: { boardId, ids: ["n2"] },
    });
    const delJson = JSON.parse(deleted.content[0].text);
    assert.equal(delJson.stats.deleted, 1);
  } finally {
    await client.close();
    backend.kill("SIGTERM");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
