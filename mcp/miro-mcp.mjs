import http from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { mermaidToMiroDsl } from "../lib/mermaid-converter.mjs";

const BACKEND_URL = (process.env.MIRO_BACKEND_URL || "http://127.0.0.1:3101").replace(/\/$/, "");
const MCP_HTTP_HOST = process.env.MIRO_MCP_HOST || process.env.HOST || "127.0.0.1";
const MCP_HTTP_PORT = Number(process.env.MIRO_MCP_PORT || 3102);

const DSL_GUIDES = {
  overview: `# MiroM01-DSL Quick Guide (Token-Efficient Whiteboard Grammar)
Use short IDs (n1, f1, s1) and NEVER write raw pixel coordinates — MiroM01 auto-layouts with elkjs.

Directives:
  @layout tree-right | tree-down | flowchart | grid | none

Primitives:
  frame f1 "Title" [blue, order:1] { ... }
  note n1 "Sticky text" [yellow, #tag1]
  text t1 "Heading" [dark, size:24]
  rect r1 "Box" [blue]
  ellipse c1 "Circle" [green]
  shape s1 <diamond|roundedRect|cylinder|parallelogram|hexagon|cloud|actor> "Label" [indigo, dashed]
  n1 -> s1 "edge label" [curved|elbow|straight]
  delete n2 s3   (in patch mode)

Colors: yellow, blue, green, pink, purple, orange, red, gray, white, dark, indigo, teal, or #RRGGBB.`,

  diagram: `# MiroM01-DSL Diagram Guide
@layout flowchart
frame f_arch "Auth Flow" [blue] {
  shape u actor "User" [gray]
  shape gw roundedRect "API Gateway" [blue]
  shape chk diamond "Valid Token?" [yellow]
  shape db cylinder "SQLite WAL" [green]
  u -> gw "HTTPS"
  gw -> chk "verify"
  chk -> db "yes" [curved]
}`,

  mindmap: `# MiroM01-DSL Mind Map Guide
Indentation defines parent-child hierarchy:
mindmap mm1 "Central Topic" [purple] {
  - mm2 "Branch A" [blue]
    - mm3 "Sub-point 1"
    - mm4 "Sub-point 2"
  - mm5 "Branch B" [green]
}`,

  doc: `# MiroM01-DSL Doc Guide (Markdown + KaTeX)
doc d1 "Paper Synthesis" [white] {
  ## Key Result
  Self-attention scales as $O(N^2)$ while SSMs scale as $O(N)$.
  - [x] Verify baseline
  - [ ] Benchmark local latency
}`,

  table: `# MiroM01-DSL Table / Kanban / Timeline Guide
Uses GFM table syntax. Views: view:table | view:kanban | view:timeline
table tbl1 "Sprint Board" [view:kanban, group:status] {
  | Task | Status (select: Todo, Doing, Done) | Priority (priority) | Due (date) |
  | --- | --- | --- | --- |
  | Build MCP server | Done | High | 2026-12-11 |
  | Mind Map Engine | Todo | Medium | 2026-12-14 |
}`,
};

async function backendFetch(path, init = {}) {
  const res = await fetch(`${BACKEND_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `Backend HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return data;
}

function okText(text) {
  return { content: [{ type: "text", text }] };
}

function okJson(obj) {
  return { content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] };
}

export function createMiroMcpServer() {
  const server = new McpServer({
    name: "miro-m01-mcp",
    version: "2.0.0",
  });

  server.registerTool(
    "miro_search_boards",
    {
      description:
        "Search local MiroM01 boards using SQLite FTS5 across titles, tags, notes, docs, and tables. Returns compact board IDs and snippets.",
      inputSchema: {
        query: z.string().optional().describe("Search keywords (omit to list recent boards)"),
        orgId: z.string().optional().describe("Optional workspace ID filter"),
        limit: z.number().int().min(1).max(50).optional().describe("Max results (default 15)"),
      },
    },
    async ({ query = "", orgId = "", limit = 15 }) => {
      const qs = new URLSearchParams();
      if (query) qs.set("q", query);
      if (orgId) qs.set("orgId", orgId);
      qs.set("limit", String(limit));
      const data = await backendFetch(`/api/search?${qs.toString()}`);
      return okJson(data);
    },
  );

  server.registerTool(
    "miro_board_outline",
    {
      description:
        "Read a token-cheap structural index of a board (frames, docs, tables, mind maps, and item counts) before loading full DSL.",
      inputSchema: {
        boardId: z.string().min(1).describe("Board ID (e.g. brd_...)"),
      },
    },
    async ({ boardId }) => {
      const outline = await backendFetch(`/api/boards/${encodeURIComponent(boardId)}/outline`);
      return okJson(outline);
    },
  );

  server.registerTool(
    "miro_read_dsl",
    {
      description:
        "Read a board, specific frame, or specific item IDs as compact MiroM01-DSL (~80% fewer tokens than JSON).",
      inputSchema: {
        boardId: z.string().min(1).describe("Board ID"),
        frameId: z.string().optional().describe("Optional frame shortId or layerId to scope read"),
        ids: z.array(z.string()).optional().describe("Optional specific item IDs"),
        includeCoords: z
          .boolean()
          .optional()
          .describe("Include @(x,y,w,h) coordinates (default false to save tokens)"),
      },
    },
    async ({ boardId, frameId, ids, includeCoords = false }) => {
      const qs = new URLSearchParams();
      if (frameId) qs.set("frameId", frameId);
      if (ids && ids.length > 0) qs.set("ids", ids.join(","));
      if (includeCoords) qs.set("includeCoords", "true");
      const query = qs.toString();
      const data = await backendFetch(
        `/api/boards/${encodeURIComponent(boardId)}/dsl${query ? `?${query}` : ""}`,
      );
      return okText(`# ${data.title} (${data.boardId})\n${data.dsl || "// (empty board)"}`);
    },
  );

  server.registerTool(
    "miro_apply_dsl",
    {
      description:
        "Create or delta-patch items on a MiroM01 board using compact MiroM01-DSL. Automatically lays out new items with elkjs and syncs open browser tabs in real time.",
      inputSchema: {
        boardId: z.string().min(1).describe("Board ID"),
        dsl: z.string().min(1).describe("MiroM01-DSL statements"),
        mode: z
          .enum(["patch", "create"])
          .optional()
          .describe("'patch' (default) updates/adds/deletes by shortId; 'create' replaces board contents"),
      },
    },
    async ({ boardId, dsl, mode = "patch" }) => {
      const result = await backendFetch(`/api/boards/${encodeURIComponent(boardId)}/dsl`, {
        method: "POST",
        body: JSON.stringify({ dsl, mode, clientId: "mcp_agent" }),
      });
      return okJson(result);
    },
  );

  server.registerTool(
    "miro_delete_items",
    {
      description: "Delete specific items from a MiroM01 board by their shortId or layerId.",
      inputSchema: {
        boardId: z.string().min(1).describe("Board ID"),
        ids: z.array(z.string().min(1)).min(1).describe("Item IDs or shortIds to delete"),
      },
    },
    async ({ boardId, ids }) => {
      const dsl = `delete ${ids.join(" ")}`;
      const result = await backendFetch(`/api/boards/${encodeURIComponent(boardId)}/dsl`, {
        method: "POST",
        body: JSON.stringify({ dsl, mode: "patch", clientId: "mcp_agent" }),
      });
      return okJson(result);
    },
  );

  server.registerTool(
    "miro_import_mermaid",
    {
      description:
        "Convert a Mermaid diagram (flowchart, graph, or mindmap) into native editable MiroM01 shapes, connectors, or mind map nodes with automatic elkjs layout.",
      inputSchema: {
        boardId: z.string().min(1).describe("Board ID"),
        mermaidCode: z.string().min(1).describe("Mermaid diagram code"),
        frameTitle: z.string().optional().describe("Optional frame title to wrap imported diagram"),
      },
    },
    async ({ boardId, mermaidCode, frameTitle }) => {
      const dsl = mermaidToMiroDsl(mermaidCode, { frameTitle: frameTitle || null });
      if (!dsl.trim()) {
        throw new Error("Could not parse any nodes from Mermaid input.");
      }
      const result = await backendFetch(`/api/boards/${encodeURIComponent(boardId)}/dsl`, {
        method: "POST",
        body: JSON.stringify({ dsl, mode: "patch", clientId: "mcp_mermaid" }),
      });
      return okJson({ ...result, generatedDsl: dsl });
    },
  );

  server.registerTool(
    "miro_get_dsl_guide",
    {
      description:
        "Load concise MiroM01-DSL syntax examples on demand (overview, diagram, mindmap, doc, or table).",
      inputSchema: {
        format: z
          .enum(["overview", "diagram", "mindmap", "doc", "table"])
          .optional()
          .describe("Guide section to load (default 'overview')"),
      },
    },
    async ({ format = "overview" }) => {
      return okText(DSL_GUIDES[format] || DSL_GUIDES.overview);
    },
  );

  return server;
}

async function runCli() {
  const useHttp = process.argv.includes("--http");

  if (!useHttp) {
    const server = createMiroMcpServer();
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error(`[miro-mcp] Connected over stdio -> ${BACKEND_URL}`);
    return;
  }

  const httpServer = http.createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, backend: BACKEND_URL }));
      return;
    }
    if (req.url !== "/mcp") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found. Use POST /mcp" }));
      return;
    }

    const server = createMiroMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    await server.connect(transport);

    let parsedBody;
    if (req.method === "POST") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString("utf8");
      if (raw.trim()) {
        try {
          parsedBody = JSON.parse(raw);
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid JSON" }));
          return;
        }
      }
    }

    await transport.handleRequest(req, res, parsedBody);
  });

  httpServer.listen(MCP_HTTP_PORT, MCP_HTTP_HOST, () => {
    console.log(
      `[miro-mcp] Streamable HTTP MCP listening on http://${MCP_HTTP_HOST}:${MCP_HTTP_PORT}/mcp -> ${BACKEND_URL}`,
    );
  });
}

// Run when executed directly as entrypoint
if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().catch((err) => {
    console.error("[miro-mcp] Fatal error:", err);
    process.exit(1);
  });
}
