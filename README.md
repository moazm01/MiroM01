# MiroM01 (`v2.0.0`)

**A local-first, zero-subscription AI Innovation Workspace — built for Students, Scholars, Entrepreneurs, Leaders, and Content Creators.**

MiroM01 runs entirely on your machine (`127.0.0.1`) with ACID-compliant SQLite (`WAL` + `FTS5`), real-time multi-tab WebSocket sync, an installable PWA shell, and a **token-efficient 7-tool MCP Server + Compact DSL** so you can drive boards from **Antigravity, Claude, Gemini, or ChatGPT** using ~80–90% fewer tokens than raw JSON.

---

## Core Capabilities

### 1. Token-Efficient AI & MCP Bridge (`mcp/miro-mcp.mjs`)
- **7-Tool Local MCP Server (`stdio` & Streamable HTTP)**: `miro_search_boards`, `miro_board_outline`, `miro_read_dsl`, `miro_apply_dsl`, `miro_delete_items`, `miro_import_mermaid`, and `miro_get_dsl_guide`.
- **Server-Side `elkjs` Auto-Layout**: AI outputs concise semantic `MiroM01-DSL` (no coordinate spam) and MiroM01 computes non-overlapping layouts automatically.
- **1-Click AI Bridge Modal**: Copy board or selection as compact DSL for ChatGPT / Claude / Gemini Web and paste AI patches back with live diff preview + `Ctrl+Z` undo. See [docs/mcp-setup.md](docs/mcp-setup.md).

### 2. Visual Thinking, Diagramming & Mind Maps
- **Flowchart Shapes (`S`)**: Rounded Rect, Diamond, Cylinder, Hexagon, Parallelogram, Cloud, Actor, with `solid | dashed | dotted` borders.
- **Smart Snapping Connectors (`A`)**: Magnetic anchor port snapping, live re-routing when moving/resizing bound shapes, `straight | curved | elbow` routing, and editable midpoint labels.
- **Keyboard Mind Map Engine (`M`)**: `Tab` adds child, `Enter` adds sibling, collapse/expand `+N` subtree badges, smooth bezier branches, and 1-click **Auto-layout Mind Map tree**.
- **Bidirectional Mermaid**: Paste Mermaid (`flowchart`, `graph`, `mindmap`, `sequenceDiagram`) directly onto the canvas (`Ctrl+V`) or copy any selection back to Mermaid.

### 3. Miro Docs on Canvas (`D`) & Upgraded Sticky Notes
- **Docs (`DocLayer`)**: Markdown + fenced code blocks + task checklists + inline `$...$` & display `$$...$$` **KaTeX** equations rendered on the canvas card.
- **Focus Drawer**: Double-click any Doc to open the **Markdown + Live KaTeX Split Preview** or **TipTap Rich Editor** + `.md` download.
- **Sticky Notes (`N`)**: Bulleted lists, `#tag` pills, and **Merge → Doc** for selected note clusters.

### 4. Structured Tables, Kanban & Timeline (`G`)
- **Single-Source Multi-View (`DataGridLayer`)**: Switch the same `rows[]` / `columns[]` dataset live between **Table** (powered by `@tanstack/react-table` with sorting & filtering), **Kanban** (drag-and-drop lanes), and **Timeline** (chronological ruler).

### 5. Miro Slides (`F5`) & Multi-Format Export
- **Presentation Mode**: Order Frames/Slides, edit **Speaker Notes**, navigate full-screen (`←`/`→`/`Space`), and toggle a **Laser Pointer**.
- **Exports**: **Multi-page Slide PDF** (`jspdf`), **Markdown Vault (`.md`)** for Obsidian/Git, **PNG**, **SVG**, and **JSON**.

### 6. Spaces, SQLite FTS5 Search (`Ctrl+K`), Persona Blueprints & PWA
- **Spaces & Tags**: Organize boards into Spaces (`University`, `Research`, `Startup`, etc.) with board tags.
- **`Ctrl+K` Global Search**: Instant SQLite FTS5 search across all boards, Docs, Mind Maps, Tables, and Notes with jump-to-layer camera centering.
- **10 Built-in Persona Blueprints + Custom Blueprints**: Cornell Notes, Algorithm Proof Sheet, Literature Matrix, Zettelkasten Graph, Lean Canvas, Product Roadmap, First-Principles Decision Tree, Pre-Mortem, OKR Deck, and Content Creator Pipeline.
- **Installable PWA**: `public/manifest.json` lets Chromium/Edge install MiroM01 as a standalone desktop app window.

---

## Quick Start

### Prerequisites
- **Node.js `>= 22.5`** (uses built-in `node:sqlite`)
- **npm**

### Install, Build & Run
```bash
npm install
npm run build

# Terminal 1: Local SQLite + WebSocket backend (127.0.0.1:3101)
npm run backend

# Terminal 2: Next.js production server (127.0.0.1:3100)
npm run start

# Optional Terminal 3: Local MCP Server (stdio or --http on 3102)
npm run mcp
```

Or use the launcher script:
```bash
./scripts/start-miro.sh --with-mcp
```

Run tests anytime with:
```bash
npm test
```

## DevSecOps Pipeline & Documentation
CI/CD quality gates, Docker containerization, Terraform AWS infrastructure (`us-east-1`), canary deployments, and observability dashboards are documented in [devops/README.md](devops/README.md):
- [Pipeline Stages](devops/02-pipeline-stages.md) — `pr-gate.yml`, `release.yml`, `infra.yml`, `preview.yml`, and `rollback.yml`
- [Architecture & ADRs](devops/08-architecture-adrs-rubric.md) — hybrid architecture diagrams and decisions
- [Failure & Recovery Proofs](devops/06-failure-tests.md) — blocked PR gate, rollback, and self-heal tests
- [Evidence Archive](devops/evidence/) — captured logs from live CI/CD and AWS runs

## License
MIT — see [LICENSE](LICENSE).
